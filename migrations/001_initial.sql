CREATE TABLE users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('student', 'coordinator'))
);
CREATE TABLE curriculum (
    id INTEGER PRIMARY KEY, subject TEXT NOT NULL, unit TEXT NOT NULL, UNIQUE (subject, unit)
);
CREATE TABLE submissions (
    id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES users(id),
    unit_id INTEGER NOT NULL REFERENCES curriculum(id), title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, approved_by INTEGER REFERENCES users(id)
);
CREATE TABLE attachments (
    id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submissions(id),
    filename TEXT NOT NULL, mime TEXT NOT NULL, content BLOB NOT NULL
);
