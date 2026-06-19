-- D1 Database Schema for Math Talent To-Do List
CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT,
    role TEXT,
    assignee TEXT,
    startDate TEXT,
    specificDate TEXT,
    timeline TEXT,
    deadline TEXT,
    status TEXT,
    description TEXT,
    notes TEXT,
    annualPlanRef TEXT -- JSON stringified reference data
);
