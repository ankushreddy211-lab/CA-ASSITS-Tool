# ASSIST-CA-Simple

A statutory tax audit and ledger compliance assistant built with **FastAPI** (Python) and **React + Vite** (TypeScript), running locally with **SQLite** persistence.

## Features
- **Ledger Ingestion**: Upload `.csv`, `.xls`, `.xlsx`, or Tally `.xml` files.
- **Deterministic Auto-Mapping**: Maps ledger accounts to Income Tax Act statutory categories (Sec. 40A(3), 40(a)(ia), 36(1)(va), 40A(2)(b), 43B(h), 269SS/ST/T).
- **Compliance Rules Engine**: Evaluates transaction-level risks, split cash payments, TDS non-deduction, and tax impact.
- **Report Export**: Generate PDF summaries, technical memos, and Excel findings reports.

## Project Structure
```text
ASSIST-CA-Simple/
├── backend/          # FastAPI app, SQLite shim, ingestion adapters, rules engine, & exporter
├── frontend/         # React + Vite + TypeScript + Tailwind + shadcn/ui
└── .gitignore
```

## Prerequisites
- **Python 3.10+**
- **Node.js 18+** & **npm**

## Getting Started

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
The API will be available at `http://localhost:8000` (interactive docs at `http://localhost:8000/docs`).

### 2. Frontend Setup
Open a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
The app will be available at `http://localhost:5173`.
