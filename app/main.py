from datetime import date, datetime
from pathlib import Path
import sqlite3
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR.parent / "data"
DATA_DIR.mkdir(exist_ok=True)
DB_PATH = DATA_DIR / "ghar_khata.db"

app = FastAPI(title="GharKhata", version="1.0.0")
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


def connect():
    """Open a short-lived SQLite connection with row access by column name."""
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialise_database():
    """Create the local demo database and seed a family budget once."""
    with connect() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                member TEXT NOT NULL,
                amount REAL NOT NULL CHECK(amount > 0),
                category TEXT NOT NULL,
                note TEXT NOT NULL,
                spent_on TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                setting_key TEXT PRIMARY KEY,
                setting_value TEXT NOT NULL
            )
        """)
        db.execute(
            "INSERT OR IGNORE INTO settings(setting_key, setting_value) VALUES (?, ?)",
            ("monthly_budget", "30000")
        )


initialise_database()


class ExpenseInput(BaseModel):
    member: str = Field(min_length=1, max_length=40)
    amount: float = Field(gt=0, le=10000000)
    category: str = Field(min_length=1, max_length=40)
    note: str = Field(default="Expense", max_length=160)
    spent_on: Optional[str] = None


class BudgetInput(BaseModel):
    amount: float = Field(gt=0, le=100000000)


@app.get("/")
def home():
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "GharKhata"}


@app.get("/api/expenses")
def list_expenses():
    with connect() as db:
        rows = db.execute(
            "SELECT * FROM expenses ORDER BY spent_on DESC, id DESC LIMIT 100"
        ).fetchall()
    return [dict(row) for row in rows]


@app.post("/api/expenses")
def create_expense(item: ExpenseInput):
    spent_on = item.spent_on or date.today().isoformat()
    try:
        date.fromisoformat(spent_on)
    except ValueError:
        raise HTTPException(status_code=400, detail="Date must use YYYY-MM-DD.")
    with connect() as db:
        cursor = db.execute("""
            INSERT INTO expenses(member, amount, category, note, spent_on, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            item.member.strip(), round(item.amount, 2), item.category.strip(),
            item.note.strip() or "Expense", spent_on, datetime.now().isoformat(timespec="seconds")
        ))
        new_id = cursor.lastrowid
        row = db.execute("SELECT * FROM expenses WHERE id = ?", (new_id,)).fetchone()
    return dict(row)


@app.delete("/api/expenses/{expense_id}")
def delete_expense(expense_id: int):
    with connect() as db:
        cursor = db.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Expense not found.")
    return {"deleted": expense_id}


@app.get("/api/budget")
def get_budget():
    with connect() as db:
        row = db.execute(
            "SELECT setting_value FROM settings WHERE setting_key = 'monthly_budget'"
        ).fetchone()
    return {"amount": float(row["setting_value"])}


@app.put("/api/budget")
def set_budget(item: BudgetInput):
    with connect() as db:
        db.execute(
            "UPDATE settings SET setting_value = ? WHERE setting_key = 'monthly_budget'",
            (str(round(item.amount, 2)),)
        )
    return {"amount": round(item.amount, 2)}


@app.get("/api/summary")
def summary():
    month = date.today().strftime("%Y-%m")
    with connect() as db:
        total_row = db.execute(
            "SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE substr(spent_on, 1, 7) = ?",
            (month,)
        ).fetchone()
        category_rows = db.execute("""
            SELECT category, SUM(amount) AS total
            FROM expenses
            WHERE substr(spent_on, 1, 7) = ?
            GROUP BY category ORDER BY total DESC
        """, (month,)).fetchall()
        member_rows = db.execute("""
            SELECT member, SUM(amount) AS total
            FROM expenses
            WHERE substr(spent_on, 1, 7) = ?
            GROUP BY member ORDER BY total DESC
        """, (month,)).fetchall()
        budget_row = db.execute(
            "SELECT setting_value FROM settings WHERE setting_key = 'monthly_budget'"
        ).fetchone()
    spent = float(total_row["total"])
    budget = float(budget_row["setting_value"])
    return {
        "month": month,
        "spent": spent,
        "budget": budget,
        "remaining": budget - spent,
        "categories": [dict(row) for row in category_rows],
        "members": [dict(row) for row in member_rows],
    }
