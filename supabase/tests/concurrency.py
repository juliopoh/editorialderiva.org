"""Run only on a disposable migrated database. Uses psql and PG* environment."""
import concurrent.futures
import json
import subprocess
import uuid


def sql(query):
    return subprocess.run(['psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], text=True, capture_output=True)


book = str(uuid.uuid4())
reservations = [str(uuid.uuid4()), str(uuid.uuid4())]
try:
    result = sql(f"insert into inventory.books(id,title,stock_on_hand) values ('{book}','Concurrency fixture',1)")
    assert result.returncode == 0, result.stderr
    def attempt(reservation):
        items = json.dumps({book: 1})
        return sql(f"begin; select public.reserve_inventory('{reservation}', '{items}'); select pg_sleep(0.5); commit;")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(attempt, reservations))
    assert sum(r.returncode == 0 for r in results) == 1, results
    failed = next(r for r in results if r.returncode != 0)
    assert 'insufficient stock' in failed.stderr, failed.stderr
    result = sql(f"select stock_on_hand,stock_reserved,available_quantity from inventory.books where id='{book}'")
    assert result.stdout.strip() == '1|1|0', result
    print('PASS: concurrent checkouts cannot reserve the same last copy')
finally:
    ids = ','.join(f"'{r}'" for r in reservations)
    result = sql(f"begin; delete from inventory.movements where book_id='{book}'; delete from inventory.reservation_items where book_id='{book}'; delete from inventory.reservations where id in ({ids}); delete from inventory.books where id='{book}'; commit;")
    assert result.returncode == 0, result.stderr
