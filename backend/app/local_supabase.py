import sqlite3
import json
import uuid

def get_db():
    conn = sqlite3.connect("local_audit.db", check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

class LocalSupabaseClient:
    def __init__(self):
        self.conn = get_db()
        self._init_tables()
        
    def _init_tables(self):
        cursor = self.conn.cursor()
        tables = [
            "audit_reports", "ledger_mappings", "tally_imports", 
            "tally_ledgers", "raw_audit_facts", "audit_violations", 
            "audit_metrics_snapshots", "clients", "ledger_mapping_memory",
            "audit_rule_execution", "audit_events"
        ]
        for t in tables:
            cursor.execute(f"CREATE TABLE IF NOT EXISTS {t} (id TEXT PRIMARY KEY, data TEXT)")
        self.conn.commit()

    def table(self, table_name):
        cursor = self.conn.cursor()
        cursor.execute(f"CREATE TABLE IF NOT EXISTS {table_name} (id TEXT PRIMARY KEY, data TEXT)")
        self.conn.commit()
        return QueryBuilder(self.conn, table_name)

    def rpc(self, fn_name, params=None):
        class RpcResponse:
            def __init__(self, conn, fn, p):
                self.conn = conn
                self.fn = fn
                self.params = p or {}
                self.data = None
            def execute(self):
                # Custom handler for calculate_report_turnover
                if self.fn == "calculate_report_turnover":
                    rep_id = self.params.get("target_report_id")
                    if rep_id:
                        cursor = self.conn.cursor()
                        cursor.execute("SELECT data FROM raw_audit_facts")
                        rows = [json.loads(r["data"]) for r in cursor.fetchall() if json.loads(r["data"]).get("report_id") == rep_id]
                        turnover = sum(float(r.get("debit") or 0) + float(r.get("credit") or 0) for r in rows)
                        cursor.execute("SELECT id, data FROM audit_reports WHERE id = ?", (rep_id,))
                        rep_row = cursor.fetchone()
                        if rep_row:
                            rep_data = json.loads(rep_row["data"])
                            rep_data["snapshotted_turnover"] = turnover
                            cursor.execute("UPDATE audit_reports SET data = ? WHERE id = ?", (json.dumps(rep_data), rep_id))
                            self.conn.commit()
                return self
        return RpcResponse(self.conn, fn_name, params)
        
    @property
    def auth(self):
        class AuthMock:
            def get_session(self):
                return {"data": {"session": {"access_token": "mock_token"}}}
        return AuthMock()

    @property
    def storage(self):
        class LocalBucket:
            def __init__(self, bucket_name):
                self.bucket_name = bucket_name
                import os
                self.base_dir = os.path.join("tmp_storage", bucket_name)
                os.makedirs(self.base_dir, exist_ok=True)

            def upload(self, path, file_content):
                import os
                dest = os.path.join(self.base_dir, path)
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(dest, "wb") as f:
                    f.write(file_content if isinstance(file_content, bytes) else file_content.encode())
                return {"path": path}

            def remove(self, paths):
                import os
                for p in paths:
                    target = os.path.join(self.base_dir, p)
                    if os.path.exists(target):
                        try:
                            os.remove(target)
                        except:
                            pass
                return paths

        class LocalStorage:
            def from_(self, bucket):
                return LocalBucket(bucket)

        return LocalStorage()

class QueryBuilder:
    def __init__(self, conn, table_name):
        self.conn = conn
        self.table_name = table_name
        self.conditions = []
        self._select = "*"
        self._order_by = None
        self._limit = None
        self._action = None
        self._data = None
        self._single = False
        
    def select(self, columns="*", count=None):
        self._action = "select"
        self._select = columns
        return self
        
    def insert(self, data):
        self._action = "insert"
        self._data = data
        return self
        
    def update(self, data):
        self._action = "update"
        self._data = data
        return self
        
    def upsert(self, data, on_conflict=None):
        self._action = "upsert"
        self._data = data
        self._on_conflict = on_conflict
        return self
        
    def delete(self):
        self._action = "delete"
        return self
        
    def eq(self, column, value):
        self.conditions.append((column, "=", value))
        return self
        
    def in_(self, column, values):
        self.conditions.append((column, "IN", values))
        return self
        
    def order(self, column, desc=False, **kwargs):
        if "ascending" in kwargs:
            desc = not kwargs["ascending"]
        self._order_by = f"{column} DESC" if desc else f"{column} ASC"
        return self
        
    def limit(self, count):
        self._limit = count
        return self
        
    def single(self):
        self._single = True
        self._limit = 1
        return self

    def maybeSingle(self):
        self._single = True
        self._limit = 1
        return self
        
    def execute(self):
        cursor = self.conn.cursor()
        cursor.execute(f"CREATE TABLE IF NOT EXISTS {self.table_name} (id TEXT PRIMARY KEY, data TEXT)")
        
        class Response:
            def __init__(self, data=None):
                self.data = data if data is not None else []
                
        if self._action == "insert" or self._action == "upsert":
            items = self._data if isinstance(self._data, list) else [self._data]
            for item in items:
                if not isinstance(item, dict):
                    continue
                if "id" not in item:
                    item["id"] = str(uuid.uuid4())
                row_id = item["id"]
                cursor.execute(f"INSERT OR REPLACE INTO {self.table_name} (id, data) VALUES (?, ?)", 
                               (row_id, json.dumps(item)))
            self.conn.commit()
            return Response(self._data if isinstance(self._data, list) else [self._data])
            
        elif self._action == "update":
            rows = self._fetch_rows()
            for row in rows:
                row_data = row.copy()
                row_data.update(self._data)
                cursor.execute(f"UPDATE {self.table_name} SET data = ? WHERE id = ?", (json.dumps(row_data), row["id"]))
            self.conn.commit()
            return Response(rows)
            
        elif self._action == "delete":
            rows = self._fetch_rows()
            for row in rows:
                cursor.execute(f"DELETE FROM {self.table_name} WHERE id = ?", (row["id"],))
            self.conn.commit()
            return Response()
            
        else: # select
            rows = self._fetch_rows()
            if self._single:
                return Response(rows[0] if rows else None)
            return Response(rows)
            
    def _fetch_rows(self):
        cursor = self.conn.cursor()
        cursor.execute(f"CREATE TABLE IF NOT EXISTS {self.table_name} (id TEXT PRIMARY KEY, data TEXT)")
        cursor.execute(f"SELECT data FROM {self.table_name}")
        all_rows = [json.loads(r["data"]) for r in cursor.fetchall()]
        
        filtered = []
        for row in all_rows:
            match = True
            for col, op, val in self.conditions:
                row_val = row.get(col)
                if op == "=" and str(row_val) != str(val):
                    match = False
                elif op == "IN":
                    val_set = [str(v) for v in val] if isinstance(val, (list, set, tuple)) else [str(val)]
                    if str(row_val) not in val_set:
                        match = False
            if match:
                filtered.append(row)
                
        if self._order_by:
            parts = self._order_by.split()
            col = parts[0]
            desc = len(parts) > 1 and parts[1].upper() == "DESC"
            def sort_key(x):
                val = x.get(col)
                if val is None:
                    return ""
                try:
                    return float(val)
                except (ValueError, TypeError):
                    return str(val)
            filtered.sort(key=sort_key, reverse=desc)
            
        if self._limit is not None:
            filtered = filtered[:self._limit]
            
        return filtered
