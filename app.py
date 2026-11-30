import base64
import json
import os
import re
import sqlite3
from contextlib import closing
from pathlib import Path

import click
from flask import Flask, jsonify, render_template, request
from werkzeug.security import generate_password_hash

app = Flask(__name__)
root = Path(app.root_path)
data_dir = Path(os.environ.get("ITSE_DATA_DIR", app.instance_path))
database = data_dir / "portfolio.sqlite3"

SUPABASE_PROJECT = "yyfnfmaprnywrgcikely"


def connect():
    data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(database)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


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


@app.get("/api/catalog")
@app.get("/api/portfolio")
def empty_portfolio():
    return jsonify([])
