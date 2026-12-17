# [2.0.0](https://github.com/AlexKletn/apiit/compare/v1.4.0...v2.0.0) (2026-12-17)


* feat!: replace the client API with Apiit 2.0 ([b785b79](https://github.com/AlexKletn/apiit/commit/b785b798cc9cfcf8b743fad9bcc2cfcdeff01401))
* feat!: replace Axios with native Fetch ([d2ece35](https://github.com/AlexKletn/apiit/commit/d2ece35410242a997c2b04b1c8fb584f3d54cde2))


### Features

* **scope:** add nested execution scopes ([5409425](https://github.com/AlexKletn/apiit/commit/540942509bd18576caac1ec56e019caf5ca3380f))


### BREAKING CHANGES

* Create hosts with host(http(options)), declare callable endpoints, and consume managed executions. The package now ships native ESM with protocol-specific entry points.
* createHost now accepts Fetch options in place of an Axios instance. Upload progress events have been removed.

# [1.4.0](https://github.com/AlexKletn/apiit/compare/v1.3.0...v1.4.0) (2024-07-29)


### Features

* updateHeaders ([1eb209c](https://github.com/AlexKletn/apiit/commit/1eb209ca408579baa32839e17a1af37da7fe5867))

# [1.3.0](https://github.com/AlexKletn/apiit/compare/v1.2.0...v1.3.0) (2024-07-29)


### Features

* promise like request api ([f7ba534](https://github.com/AlexKletn/apiit/commit/f7ba5347c48f91d0c118652775e20ea5369dae3f))

# [1.2.0](https://github.com/AlexKletn/apiit/compare/v1.1.1...v1.2.0) (2023-12-29)


### Features

* endpoint config simplify ([41fa033](https://github.com/AlexKletn/apiit/commit/41fa033cf8925b9ce707eb87bd69b7e2d2fcce9a))

## [1.1.1](https://github.com/AlexKletn/apiit/compare/v1.1.0...v1.1.1) (2023-12-23)


### Bug Fixes

* exclude tests from build ([bd52bde](https://github.com/AlexKletn/apiit/commit/bd52bdee5509bb4b0c5e9b3faeae81d11fff21e4))

# [1.1.0](https://github.com/AlexKletn/apiit/compare/v1.0.2...v1.1.0) (2023-12-23)


### Features

* headers in endpoint and request ([ef04365](https://github.com/AlexKletn/apiit/commit/ef04365815040bc9642361c7317f42285ba7bdc8))

## [1.0.2](https://github.com/AlexKletn/apiit/compare/v1.0.1...v1.0.2) (2023-12-23)


### Bug Fixes

* depends fix ([a995f02](https://github.com/AlexKletn/apiit/commit/a995f0219c88f324e32961af931fd3b975e5f35e))
* errors after tests ([bf2f1c6](https://github.com/AlexKletn/apiit/commit/bf2f1c6b6ec59d2302224df11306fbdf2eefbe0c))

## [1.0.1](https://github.com/AlexKletn/apiit/compare/v1.0.0...v1.0.1) (2023-12-22)


### Bug Fixes

* host create signature ([911ad10](https://github.com/AlexKletn/apiit/commit/911ad10f36caa02dad1b5da8a49198e8678fda0e))

# 1.0.0 (2023-12-21)


### Bug Fixes

* host constructor ([14c5154](https://github.com/AlexKletn/apiit/commit/14c5154089a008364a6cf748ed2fb184a4d1403f))
* lockfile ([0f99bae](https://github.com/AlexKletn/apiit/commit/0f99bae3761f6131f2e4366ca2d90b5b6abf22b7))
* package types ([92ac868](https://github.com/AlexKletn/apiit/commit/92ac868740a8455ea8e6ff3ab17d6765b158ae17))
* package-lock ([927cf74](https://github.com/AlexKletn/apiit/commit/927cf74291281d23cb1257446dedbcf56e41498f))
* request error ([859f377](https://github.com/AlexKletn/apiit/commit/859f377c98dffd740883965b45b4f7f2a51713a2))
* request error ([bd2b27c](https://github.com/AlexKletn/apiit/commit/bd2b27cb3eea026dceba19258ea8d7f283e78c4a))
* request parser ([21e19d0](https://github.com/AlexKletn/apiit/commit/21e19d01e6e071ed676cf3bd94b526838096a048))
* types ([241dbc5](https://github.com/AlexKletn/apiit/commit/241dbc553fe6a0a8af27f58eaa63daaaf89dec0a))
* types ([98a5fc3](https://github.com/AlexKletn/apiit/commit/98a5fc33222eb4742727745933a3c9a3fafab941))


### Features

* constructors ([ab72559](https://github.com/AlexKletn/apiit/commit/ab72559eeff07003da0e44edef585b4482cf23a3))
* docs ([b099a7b](https://github.com/AlexKletn/apiit/commit/b099a7b3ce8a66c7ebef843f2f33d165403526f2))
* docs ([a45b02e](https://github.com/AlexKletn/apiit/commit/a45b02e80723a9467063680f3f6bee7a8c65f38f))
* docs ([18802f3](https://github.com/AlexKletn/apiit/commit/18802f33911bb2ec685d29119eb8e956b711cbb2))
* docs ([70dbc55](https://github.com/AlexKletn/apiit/commit/70dbc5501a067a608d5f6bdc723ac4f76ecfd7c7))
* events ([8b3b827](https://github.com/AlexKletn/apiit/commit/8b3b82751e1bb4859d7c399a0e108a1ce56b1586))
* host, endpoint, request and respose implement ([7269e54](https://github.com/AlexKletn/apiit/commit/7269e54f93d426fc5da60e21eea9e5d74a0d9f59))
* readme ([a5dab62](https://github.com/AlexKletn/apiit/commit/a5dab62d0fa3bb91662e0a835a69a0c4b43fa577))
* readme ([d3d38eb](https://github.com/AlexKletn/apiit/commit/d3d38eb8a3d988a81541e4ac0ff099d68490687a))
* request exception ([593f8c1](https://github.com/AlexKletn/apiit/commit/593f8c12d537d72b900c4b3018d6b5ab8b5440ad))
* update apis ([5224d06](https://github.com/AlexKletn/apiit/commit/5224d069e0b0fe7d2a44cc0ff473a9d4a0bd148e))
* update README ([f727375](https://github.com/AlexKletn/apiit/commit/f727375a5986a9d515e190187f90dccd37140d3a))
* update README ([e5abcf0](https://github.com/AlexKletn/apiit/commit/e5abcf0ff99084ce44379d9867ba6d9609d1f8de))
* update version ([54524b8](https://github.com/AlexKletn/apiit/commit/54524b88ed983c002097ddfd4f70d3fc9a8b9b32))
