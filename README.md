# ThruputScan

[![Thruput Futurenet](https://img.shields.io/badge/Thruput_Futurenet-v0.1.38-2338e0)](https://thruput.network)
[![@thruputchain/client](https://img.shields.io/badge/%40thruputchain%2Fclient-0.31.0-2338e0?logo=npm)](https://www.npmjs.com/package/@thruputchain/client)
[![@thruputchain/protocol](https://img.shields.io/badge/%40thruputchain%2Fprotocol-0.22.0-2338e0?logo=npm)](https://www.npmjs.com/package/@thruputchain/protocol)
[![Node](https://img.shields.io/badge/Node-24-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-11-f69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![License](https://img.shields.io/badge/License-Apache_2.0-d22128)](LICENSE)

> **Community explorer.** Not run by the Thruput team or SDF.

A block explorer for [Project Thruput](https://thruput.network): blocks, transactions,
accounts and contracts in plain words.

![ThruputScan home page](.github/screenshot.png)

## URLs

| Page | URL |
|---|---|
| Transaction | `thruputscan.com/tx/<hash>` |
| Block | `thruputscan.com/block/<height>` |
| Account or contract | `thruputscan.com/address/<address>` |
| Search | `thruputscan.com/search?q=<block, hash, address or contract name>` |

Addresses work in Base58 or Z… StrKey. On your own copy, use `localhost:8080` instead.
AI agents: start at `/llms.txt`. Every page is readable without JavaScript and has a JSON
twin under `/api`.

## Run on Futurenet

```sh
docker build -t thruput-explorer .
docker run -p 8080:8080 thruput-explorer
```

Open http://localhost:8080.

## Run on your local devnet

Start your devnet first, then point the explorer at its RPC. Change `9545` if your devnet
uses another port.

```sh
# Linux
docker run -p 8080:8080 --add-host=host.docker.internal:host-gateway \
  thruput-explorer --rpc-url http://host.docker.internal:9545

# macOS / Windows (Docker Desktop)
docker run -p 8080:8080 thruput-explorer --rpc-url http://host.docker.internal:9545
```

Inside the container `localhost` is the container itself, so use `host.docker.internal`
instead of `localhost` or `127.0.0.1`.

## Options

| Flag | Env | Default |
|---|---|---|
| `--rpc-url` | `RPC_URL` | `https://rpc.thruput.network` |
| `--port` | `PORT` | `8080` |

## Develop

Node 24 and pnpm 11.

```sh
pnpm install
pnpm dev     # http://localhost:5173, reads Futurenet
pnpm test
```

On a local devnet: `RPC_URL=http://127.0.0.1:9545 pnpm dev`.

Running your own public copy? Remove the Google Tag Manager snippet in `apps/web/index.html`.

## License

[Apache 2.0](LICENSE). Fonts in `packages/kontur/fonts` are under the
[SIL Open Font License 1.1](packages/kontur/fonts/OFL.txt).
