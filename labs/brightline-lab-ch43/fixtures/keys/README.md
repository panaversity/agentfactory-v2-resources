# People's test keys (Lab 43)

Empty in the download. The kit makes them on your laptop the first time it runs (`npm run phone -- keys`):

| File | What it is |
| --- | --- |
| `<person>.key.pem` | A person's own key, Ed25519, PKCS#8, for Kamran, the maintenance lead, Farah and a stranger. Test keys made for this lab, never real ones. On a real phone the key is made on the phone and never leaves it |
| `<person>.pub.pem` | Its public key. Not a secret |
| `resume-list.yaml` | The cold room's resume list: Kamran and the maintenance lead, with their public keys. The device keeps it (43.3) |

`scripts/phone.mjs` is each person's phone: it signs an approval of exactly the request the person was shown, or a resume after a stop. The worker never holds one of these keys, and nothing in `src/` or `twin/` reads this folder. Git ignores every file here but this one. Never copy a key into a chat, a note or another folder.
