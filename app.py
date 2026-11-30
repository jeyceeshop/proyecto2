import base64
import json
import os
import re
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path

import click
from flask import Flask, abort, g, jsonify, render_template, request, send_file, session
from io import BytesIO
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

app = Flask(__name__)
root = Path(app.root_path)
data_dir = Path(os.environ.get("ITSE_DATA_DIR", app.instance_path))
public_only = os.environ.get("VERCEL") == "1"
if not public_only:
    data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
database = data_dir / "portfolio.sqlite3"

SUPABASE_PROJECT = "yyfnfmaprnywrgcikely"
MAX_BYTES = 100_000_000
app.config.update(
    SECRET_KEY=os.environ.get("ITSE_SECRET_KEY"),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("ITSE_HTTPS") == "1",
    MAX_CONTENT_LENGTH=MAX_BYTES + 1_000_000,
    MAX_FORM_PARTS=25,
)
if not public_only and not app.secret_key:
    key_file = data_dir / "session.key"
    try:
        with os.fdopen(os.open(key_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
            f.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    app.secret_key = key_file.read_text().strip()


def connect():
    db = sqlite3.connect(database)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def db():
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_error):
    conn = g.pop("db", None)
    if conn:
        conn.close()


@app.cli.command("migrate")
def migrate():
    """Apply pending database migrations."""
    with closing(connect()) as conn, conn:
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        for migration in sorted((root / "migrations").glob("*.sql")):
            number = int(migration.name.split("_", 1)[0])
            if number > version:
                script = migration.read_text()
                conn.executescript(f"BEGIN IMMEDIATE;\n{script}\nPRAGMA user_version = {number};\nCOMMIT;")
    click.echo("Schema ready.")


@app.cli.command("user-add")
@click.argument("username")
@click.option("--role", type=click.Choice(["student", "coordinator"]), default="student")
@click.option("--public-name", default="", help="Authorized name for public attribution.")
@click.password_option()
def user_add(username, role, public_name, password):
    """Provision an individual account."""
    if not username.strip() or len(password) < 12:
        raise click.ClickException("Use a username and a password of at least 12 characters.")
    with closing(connect()) as conn, conn:
        try:
            conn.execute("INSERT INTO users (username,password_hash,role,public_name) VALUES (?,?,?,?)",
                         (username.strip(), generate_password_hash(password), role, public_name.strip()))
        except sqlite3.IntegrityError as error:
            raise click.ClickException("Username already exists.") from error


@app.cli.command("user-public-name")
@click.argument("username")
@click.argument("public_name")
def user_public_name(username, public_name):
    """Set or clear the authorized public attribution for an existing account."""
    with closing(connect()) as conn, conn:
        if not conn.execute("UPDATE users SET public_name=? WHERE username=?",
                            (public_name.strip(), username)).rowcount:
            raise click.ClickException("Account not found.")


@app.cli.command("unit-add")
@click.argument("subject")
@click.argument("unit")
def unit_add(subject, unit):
    """Register a confirmed subject and unit."""
    if not subject.strip() or not unit.strip():
        raise click.ClickException("Subject and unit are required.")
    with closing(connect()) as conn, conn:
        conn.execute("INSERT OR IGNORE INTO curriculum(subject,unit) VALUES (?,?)",
                     (subject.strip(), unit.strip()))


def current_user():
    return db().execute("SELECT id,username,role FROM users WHERE id=?",
                        (session.get("user_id"),)).fetchone()


@app.before_request
def protect_mutations():
    if public_only:
        if request.path in ("/api/portfolio", "/api/catalog"):
            return jsonify([])
        if request.path.startswith("/api/"):
            return jsonify(error="portal_unavailable"), 503
        if request.path.startswith("/files/"):
            abort(404)
    if request.method == "POST":
        token = session.get("csrf")
        supplied = request.headers.get("X-CSRF-Token", "")
        if not token or not secrets.compare_digest(token, supplied):
            abort(403)


@app.after_request
def protect_responses(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.path.startswith(("/api/", "/files/")):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.errorhandler(400)
@app.errorhandler(401)
@app.errorhandler(403)
@app.errorhandler(404)
@app.errorhandler(413)
def http_error(error):
    return jsonify(error=error.code), error.code


def supabase_public_key():
    for variable in ("SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY"):
        key = os.environ.get(variable, "").strip()
        if re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
            return key
        parts = key.split(".")
        if len(parts) != 3 or not all(re.fullmatch(r"[A-Za-z0-9_-]+", part) for part in parts):
            continue
        try:
            payload = parts[1] + "=" * (-len(parts[1]) % 4)
            claims = json.loads(base64.urlsafe_b64decode(payload))
        except ValueError:
            continue
        if isinstance(claims, dict) and claims.get("role") == "anon" and claims.get("ref") == SUPABASE_PROJECT:
            return key
    return ""


@app.get("/")
@app.get("/investigacion")
@app.get("/integrantes")
@app.get("/portafolio")
@app.get("/portal")
def page():
    return render_template(
        "index.html",
        supabase_url=f"https://{SUPABASE_PROJECT}.supabase.co",
        supabase_key=supabase_public_key(),
    )


@app.get("/api/session")
def session_info():
    user = current_user()
    return jsonify(user=dict(user) if user else None, csrf=session.setdefault("csrf", secrets.token_urlsafe(32)))


@app.post("/api/login")
def login():
    form = request.get_json(silent=True) or {}
    if not isinstance(form, dict) or not all(isinstance(form.get(key), str) for key in ("username", "password")):
        abort(400)
    if len(form["username"]) > 200 or len(form["password"]) > 512:
        abort(400)
    user = db().execute("SELECT * FROM users WHERE username=?", (form["username"].strip(),)).fetchone()
    if not user or not check_password_hash(user["password_hash"], form["password"]):
        abort(401)
    session.clear()
    session["user_id"] = user["id"]
    return session_info()


@app.post("/api/logout")
def logout():
    session.clear()
    return session_info()


@app.get("/api/catalog")
def catalog():
    rows = db().execute("SELECT * FROM curriculum ORDER BY subject, id")
    return jsonify([dict(row) for row in rows])


def submissions(condition, parameters=()):
    rows = db().execute(
        f"""SELECT submissions.id,title,status,subject,unit,username,created_at,
               public_name AS author,description,learning
        FROM submissions JOIN curriculum ON unit_id=curriculum.id JOIN users ON student_id=users.id
        WHERE {condition} ORDER BY submissions.id DESC""", parameters)
    result = []
    for row in rows:
        item = dict(row)
        files = db().execute("SELECT id,filename,mime FROM attachments WHERE submission_id=? ORDER BY id",
                             (row["id"],))
        item["files"] = [dict(file) for file in files]
        result.append(item)
    return result


@app.get("/api/portfolio")
def portfolio():
    items = submissions("status='approved'")
    for item in items:
        item.pop("username")
    return jsonify(items)


@app.get("/api/submissions")
def private_submissions():
    user = current_user()
    if not user:
        abort(401)
    if user["role"] == "coordinator":
        return jsonify(submissions("1=1"))
    return jsonify(submissions("student_id=?", (user["id"],)))


@app.post("/api/submissions")
def submit():
    user = current_user()
    if not user or user["role"] != "student":
        abort(403)
    files = request.files.getlist("files")
    title = request.form.get("title", "").strip()
    description = request.form.get("description", "").strip()
    learning = request.form.get("learning", "").strip()
    unit_id = request.form.get("unit_id", type=int)
    if not title or len(title) > 160 or not 1 <= len(files) <= 10:
        abort(400)
    if not 1 <= len(description) <= 2000 or not 1 <= len(learning) <= 2000:
        abort(400)
    if not db().execute("SELECT 1 FROM curriculum WHERE id=?", (unit_id,)).fetchone():
        abort(400)
    total = 0
    with db():
        submission_id = db().execute(
            "INSERT INTO submissions(student_id,unit_id,title,description,learning,status) VALUES (?,?,?,?,?,?)",
            (user["id"], unit_id, title, description, learning, "approved")).lastrowid
        for file in files:
            content = file.stream.read(MAX_BYTES - total + 1)
            total += len(content)
            if total > MAX_BYTES:
                abort(413)
            if not content or not file.filename:
                abort(400)
            mime = "application/octet-stream"
            if content.startswith(b"\x89PNG\r\n\x1a\n"):
                mime = "image/png"
            elif content.startswith(b"\xff\xd8\xff"):
                mime = "image/jpeg"
            elif content.startswith(b"RIFF") and content[8:12] == b"WEBP":
                mime = "image/webp"
            elif content.startswith(b"%PDF-"):
                mime = "application/pdf"
            db().execute("INSERT INTO attachments(submission_id,filename,mime,content) VALUES (?,?,?,?)",
                         (submission_id, secure_filename(file.filename)[:200] or "file", mime, content))
    return jsonify(id=submission_id, status="approved"), 201


@app.post("/api/submissions/<int:submission_id>/publish")
def publish(submission_id):
    user = current_user()
    if not user or user["role"] != "student":
        abort(403)
    with db():
        changed = db().execute(
            "UPDATE submissions SET status='approved' WHERE id=? AND student_id=? AND status='pending'",
            (submission_id, user["id"])).rowcount
    if not changed:
        abort(404)
    return jsonify(status="approved")


@app.get("/files/<int:file_id>")
def attachment(file_id):
    file = db().execute(
        """SELECT attachments.*,status,student_id FROM attachments JOIN submissions
        ON submission_id=submissions.id WHERE attachments.id=?""", (file_id,)).fetchone()
    if not file:
        abort(404)
    if file["status"] != "approved":
        user = current_user()
        if not user or (user["id"] != file["student_id"] and user["role"] != "coordinator"):
            abort(404)
    return send_file(BytesIO(file["content"]), mimetype=file["mime"], download_name=file["filename"],
                     as_attachment=not (file["mime"].startswith("image/") or file["mime"] == "application/pdf"), max_age=0)
