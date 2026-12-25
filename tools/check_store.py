"""Buys and wears frames on a real running server, like a user would."""
import json, urllib.error, urllib.request
URL = 'http://127.0.0.1:8787'

def call(path, token='', body=None, method=None):
    req = urllib.request.Request(URL + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={'Authorization': f'Bearer {token}'}, method=method)
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, json.load(e)

def check(label, ok):
    print('PASS' if ok else 'FAIL', label)
    if not ok: raise SystemExit(1)

token = call('/api/register', method='POST')[1]['token']
code, s = call('/api/store', token); check('store opens', code == 200 and s['coins'] >= 999_000_000 and not s['owned'])
code, s = call('/api/store/buy', token, {'id': 'nepal', 'plan': '30'}); check('buy puts the frame on', code == 200 and s['worn'] == 'nepal')
check('testing: coins stay unlimited', s['coins'] == 999_999_999)
code, _ = call('/api/store/buy', token, {'id': 'uk', 'plan': 'life'}); check('lifetime can be bought', code == 200)
code, s = call('/api/store/use', token, {'id': ''}); check('take off', s['worn'] == '')
code, s = call('/api/store/use', token, {'id': 'nepal'}); check('use again', s['worn'] == 'nepal')
code, _ = call('/api/store/use', token, {'id': 'svip1'}); check('SVIP locked', code == 403)
code, _ = call('/api/store/buy', token, {'id': 'svip1', 'plan': 'life'}); check('SVIP cannot be bought', code == 400)
uid = call('/api/me', token)[1]['uid']
check('others can see the frame', call(f'/api/worn?u={uid}')[1] == {uid: 'nepal'})
