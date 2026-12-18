# The device's test key (Lab 42)

Empty in the download. The kit makes one key pair on your laptop the first time it runs (`npm run pki`):

| File | What it is |
| --- | --- |
| `device.key.pem` | The cold room's device key: Ed25519, PKCS#8. A test key made for this lab, never a real one. On a real board it is made on the chip and never leaves it |
| `device.pub.pem` | Its public key. The twin is given it when the device is enrolled; it is not a secret |

The device signs the twin's fresh random value with `device.key.pem` each time the link opens. Git ignores both files. Never copy the key into a chat, a note or another folder.
