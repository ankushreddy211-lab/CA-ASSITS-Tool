// Local Supabase Client connected to local FastAPI / SQLite Backend
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

class LocalTableQuery {
  private tableName: string;
  private params: Record<string, any> = {};

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  eq(column: string, value: any) {
    this.params[column] = value;
    return this;
  }

  order(column: string, options?: { ascending?: boolean } | boolean) {
    let asc = true;
    if (typeof options === 'boolean') {
      asc = !options;
    } else if (options && typeof options.ascending === 'boolean') {
      asc = options.ascending;
    }
    const dir = asc ? 'asc' : 'desc';
    this.params['order'] = `${column}.${dir}`;
    return this;
  }

  limit(count: number) {
    this.params['limit'] = count;
    return this;
  }

  async maybeSingle(): Promise<{ data: any; error: any }> {
    this.params['limit'] = 1;
    const res = await this.execute();
    const item = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data;
    return { data: item, error: res.error };
  }

  async single(): Promise<{ data: any; error: any }> {
    return this.maybeSingle();
  }

  async execute(): Promise<{ data: any; error: any }> {
    try {
      const url = new URL(`${API_URL}/api/table/${this.tableName}`);
      Object.entries(this.params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          url.searchParams.append(k, String(v));
        }
      });
      const resp = await fetch(url.toString());
      if (!resp.ok) {
        return { data: [], error: new Error(`HTTP ${resp.status}`) };
      }
      const data = await resp.json();
      return { data: data || [], error: null };
    } catch (err: any) {
      console.error(`Failed to fetch ${this.tableName}:`, err);
      return { data: [], error: err };
    }
  }

  then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export const supabase = {
  auth: {
    getUser: async () => ({ data: { user: { id: "local-user" } }, error: null }),
    getSession: async () => ({ data: { session: { access_token: "local-token" } }, error: null }),
    signOut: async () => ({ error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } })
  },
  channel: (name: string) => ({
    on: () => ({ subscribe: () => {} }),
    unsubscribe: () => {}
  }),
  storage: {
    from: (bucket: string) => ({
      upload: async (path: string, file: File) => {
        return { data: { path }, error: null };
      }
    })
  },
  from: (table: string) => ({
    select: (columns?: string) => new LocalTableQuery(table),
    insert: async (data: any) => {
      try {
        const resp = await fetch(`${API_URL}/api/table/${table}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        const res = await resp.json();
        return { data: res.data, error: null };
      } catch (err: any) {
        return { data: null, error: err };
      }
    },
    update: (data: any) => {
      const filters: Record<string, any> = {};
      const queryObj = {
        eq: (col: string, val: any) => {
          filters[col] = val;
          return queryObj;
        },
        in: (col: string, vals: any[]) => {
          filters[col] = vals;
          return queryObj;
        },
        then: async (onfulfilled?: any, onrejected?: any) => {
          try {
            const resp = await fetch(`${API_URL}/api/table/${table}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ data, filters })
            });
            const res = await resp.json();
            const result = { data: res.data, error: null };
            return onfulfilled ? onfulfilled(result) : result;
          } catch (err: any) {
            const result = { data: null, error: err };
            return onrejected ? onrejected(result) : result;
          }
        }
      };
      return queryObj;
    }
  })
};

export const getCurrentUser = async () => ({ id: "local-user" });
export const signOut = async () => ({ error: null });

export const auditData = {
  getReports: async () => {
    try {
      const resp = await fetch(`${API_URL}/api/table/audit_reports`);
      const data = await resp.json();
      return { data, error: null };
    } catch (e: any) {
      return { data: [], error: e };
    }
  },
  uploadLedger: async (file: File, userId: string) => {
    return { data: { path: "local-path" }, error: null, filePath: "local-path" };
  },
  logViolation: async (v: any) => ({ data: null, error: null })
};