"""Cover pictures for collections."""
import io
from conftest import png_bytes

def pic(name="c.png"): return (io.BytesIO(png_bytes()), name)
def files(env): return sorted(p.name for p in (env.data / "uploads" / "photos").iterdir())
def cover(env): return env.db().execute("SELECT photo FROM pools WHERE id=1").fetchone()[0]
def put(c, pid=1, **kw): return c.post(f"/collections/{pid}/cover", {"photo": pic()}, content_type="multipart/form-data", **kw)

def test_add_replace_and_remove_a_cover(env, amy):
    amy.post("/collections", {"name": "Knitting"})
    assert 'class="tile-photo"' not in amy.html("/") and amy.get("/collections/1/cover").status_code == 404
    put(amy); first = cover(env); assert first and files(env) == [first]
    r = amy.get("/collections/1/cover"); assert r.status_code == 200 and r.data[:2] == b"\xff\xd8"
    assert 'class="tile-photo" src="/collections/1/cover"' in amy.html("/") and "pool-cover" in amy.html("/collections/1")
    put(amy); second = cover(env); assert second != first and files(env) == [second]
    amy.post("/collections/1/cover", {"remove": "1"}); assert cover(env) == "" and files(env) == []

def test_bad_picture_is_refused(env, amy):
    amy.post("/collections", {"name": "Knitting"})
    page = amy.post("/collections/1/cover", {"photo": (io.BytesIO(b"nope"), "x.png")}, content_type="multipart/form-data",
                    follow_redirects=True).get_data(as_text=True)
    assert cover(env) == "" and "be read" in page

def test_who_may_change_it(env, amy, bob):
    amy.post("/collections", {"name": "Knitting"}); put(amy); mine = cover(env)
    assert bob.get("/collections/1/cover").status_code == 404 and put(bob).status_code == 404
    amy.post("/collections/1/share", {"username": "bob"})                       # view only
    assert bob.get("/collections/1/cover").status_code == 200 and put(bob).status_code == 404
    assert bob.post("/collections/1/cover", {"remove": "1"}).status_code == 404 and cover(env) == mine
    assert 'action="/collections/1/cover"' not in bob.html("/collections/1")
    amy.post("/collections/1/share", {"username": "bob", "role": "edit"})      # can edit
    assert 'action="/collections/1/cover"' in bob.html("/collections/1")
    put(bob); assert cover(env) != mine and len(files(env)) == 1

def test_cover_files_go_with_the_collection_and_count_towards_the_limit(env, amy, monkeypatch):
    core = env.core
    amy.post("/collections", {"name": "Knitting"}); put(amy)
    size = (env.data / "uploads" / "photos" / cover(env)).stat().st_size
    with core.app.app_context(): assert core.used_bytes(1) == size
    monkeypatch.setattr(core, "QUOTA", size // 2); before = cover(env)
    page = put(amy, follow_redirects=True).get_data(as_text=True)
    assert "storage limit" in page and cover(env) == before and files(env) == [before]
    amy.post("/collections/1/delete"); assert files(env) == []
