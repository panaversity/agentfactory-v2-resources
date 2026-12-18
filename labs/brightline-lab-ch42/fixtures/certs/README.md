# Test certificates (Lab 42)

Empty in the download. The kit makes them on your laptop the first time it runs (`npm run pki` makes them too), with `device/kit42`'s `kit42-pki`:

| File | What it is |
| --- | --- |
| `issuer.pem` | The lab's test issuer: a certificate authority made on your laptop for this lab and nothing else. The device trusts it as well as the operating system's list |
| `twin.pem`, `twin.key.pem` | A certificate for `localhost` and `127.0.0.1` from the test issuer: the right server |
| `wrong-name.pem`, `wrong-name.key.pem` | A certificate for another name, `not-the-twin.test`, from the same test issuer. The device must refuse it |
| `stranger.pem`, `stranger.key.pem` | A certificate for `localhost` from an issuer nobody trusts (it signed itself). The device must refuse it too |

The issuer's own key is never written down, so nothing can make another certificate from it. Git ignores the `.pem` files: they are made for your laptop, never shared, and never used outside this lab. Delete them and the kit makes new ones.
