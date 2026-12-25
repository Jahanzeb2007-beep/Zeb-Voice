"""Uses a real running server like the Official, a seller and a user would."""
import hashlib, json, sys, urllib.error, urllib.request
URL = 'http://127.0.0.1:8787'
BOSS = 'ci-only-official-token'   # only ever an Official on the throw-away test server
uid_of = lambda t: hashlib.sha256(t.encode()).hexdigest()[:24]
if sys.argv[1:] == ['official']:
    print(uid_of(BOSS)); raise SystemExit

def call(path, token='', body=None, method=None):
    req = urllib.request.Request(URL + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={'Authorization': f'Bearer {token}'}, method=method)
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, json.load(e)

def check(label, ok):
    print('PASS' if ok else 'FAIL', label)
    if not ok: raise SystemExit(1)

def account(token=None):
    token = token or call('/api/register', method='POST')[1]['token']
    call('/api/me', token, {'username': 'Test'}, 'PUT')
    return token, uid_of(token)

boss, _ = account(BOSS); seller, sid = account(); user, uid = account()
check('new user has no coins', call('/api/store', user)[1]['coins'] == 0)
check('user cannot open Data Center', call('/api/data', user, {})[0] == 403)
form = {'uid': sid, 'name': 'Ali', 'whatsapp': '920000000000', 'cnic': '0000000000000', 'role': 'seller', 'coins': 500000}
check('Official adds a seller with coins', call('/api/data/seller', boss, form)[0] == 200 and call('/api/data', seller, {})[1]['coins'] == 500000)
check('seller cannot add sellers', call('/api/data/seller', seller, form)[0] == 403)
check('seller cannot send more than he has', call('/api/data/send', seller, {'uid': uid, 'coins': 500001})[0] == 400)
check('seller sends to user', call('/api/data/send', seller, {'uid': uid, 'coins': 200000})[1]['coins'] == 300000)
code, s = call('/api/store/buy', user, {'id': 'nepal', 'plan': '30'}); check('user buys a frame and it is on', code == 200 and s['worn'] == 'nepal' and s['coins'] == 110000)
check('others can see the frame', call(f'/api/worn?u={uid}')[1] == {uid: 'nepal'})
check('SVIP locked', call('/api/store/use', user, {'id': 'svip1'})[0] == 403)
code, r = call('/api/recharge', user); check('recharge: packs, currency and the seller', code == 200 and len(r['packs']) == 8 and r['rate'] > 0 and r['sellers'][0]['name'] == 'Ali')
check('CNIC is never shown to users', 'cnic' not in json.dumps(r))
form.update(role='official_seller', coins=0)
check('Official Coin Seller never runs out', call('/api/data/seller', boss, form)[0] == 200 and call('/api/data/send', seller, {'uid': uid, 'coins': 10**9})[1]['coins'] == 999999999999)
