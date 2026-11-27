import socket
import psycopg2
import urllib.parse

# Decode the password just in case, though libpq handles urlencoded strings well
conn_str = "postgresql://postgres:FoodDir%401232016%40Dbb@db.nphbiqcfzeseapzwgwur.supabase.co:5432/postgres"


POOLER_REGIONS = (
    "eu-central-1",
    "eu-west-1",
    "eu-west-2",
    "eu-north-1",
    "us-east-1",
    "us-west-1",
    "ap-southeast-1",
    "ap-northeast-1",
    "ap-south-1",
    "sa-east-1",
    "ca-central-1",
)


def connect(url: str):
    parsed = urllib.parse.urlparse(url)
    password = urllib.parse.unquote(parsed.password or "")
    kwargs = {
        "host": parsed.hostname,
        "port": parsed.port or 5432,
        "dbname": parsed.path.lstrip("/") or "postgres",
        "user": urllib.parse.unquote(parsed.username or "postgres"),
        "password": password,
        "sslmode": "require",
        "connect_timeout": 12,
    }
    try:
        return psycopg2.connect(**kwargs)
    except psycopg2.OperationalError as exc:
        text = str(exc).lower()
        if "translate host name" not in text and "getaddrinfo" not in text and "unreachable" not in text:
            raise
    # The direct database host is IPv6-only. Use the IPv4 session pooler.
    host = parsed.hostname or ""
    project_ref = host.split(".")[1] if host.startswith("db.") and host.count(".") >= 2 else ""
    if not project_ref:
        raise psycopg2.OperationalError("database host is unreachable and the project ref is missing")
    last_error: Exception | None = None
    for region in POOLER_REGIONS:
        pool_host = f"aws-0-{region}.pooler.supabase.com"
        try:
            conn = psycopg2.connect(
                host=pool_host,
                port=5432,
                dbname=kwargs["dbname"],
                user=f"postgres.{project_ref}",
                password=password,
                sslmode="require",
                connect_timeout=8,
            )
            print(f"Connected through the {region} pooler.")
            return conn
        except Exception as exc:
            last_error = exc
            continue
    raise psycopg2.OperationalError("could not reach the database through the session pooler") from last_error


try:
    conn = connect(conn_str)
    conn.autocommit = True
    with conn.cursor() as cur:
        with open("supabase_schema.sql", "r", encoding="utf-8") as f:
            sql = f.read()
        print("Executing schema...")
        cur.execute(sql)
        print("Notifying pgrst...")
        cur.execute("NOTIFY pgrst, 'reload schema'")
        print("Schema applied successfully!")
except Exception as e:
    import re
    text = re.sub(r"postgres(?:ql)?://\S+", "postgresql://redacted", str(e))
    print(f"Error: {text[:400]}")
