# Upstream

Volna Native patches the official Yandex Music desktop 5.130.1 and Android 24026582 applications. The desktop runtime in native/ is independent of PulseSync and does not include its SDK, runtime or addon loader. Earlier private experiments are excluded from this repository.

Catalogue interoperability and original public data sources: Hazzz895/FckCensor, fcensor-data/FkCensorData and Iakovyt/Yandex-Music-UnCensored-Data. Current metadata and audio mappings are published separately at https://github.com/Kamilhik/Volna-Uncensored-Data.

Discord IPC implementation follows Discord's public RPC specification: https://github.com/discord/discord-api-docs/blob/main/developers/topics/rpc.mdx. No Discord account tokens or bot tokens are used.

Original Yandex Music binaries, signing keys, account data and environment credentials are excluded from this source repository.

The MIT license covers Volna's own source code. Yandex Music, Chromium/Electron components and audio recordings retain their respective licenses and ownership. Packaged third-party notices are preserved in desktop distributions.
