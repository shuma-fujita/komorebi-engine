# Graphics Engine

カメラ、描画スナップショット、WebGL/Three.js描画、材質・発光・照明・影・大気・天体表示、深度精度を担当。旧3d/camera・rendererの実装を同一blobで移管。World・Controller・Universeへの直接依存なし。Three.jsの外部参照は従来どおり。天体の位置・光源等は利用側から渡す。`npm test` で既存描画契約を検証する。カメラと入力の統合テストはルート tests/ に保持。

- Renderer: `createRenderer("A" | "B", {profile:"mesh"})` でメッシュ描画。APIは`initialize({canvas})`、`render(snapshot)`、`resize()`、`dispose()`です。
- メッシュA/Bの任意API `releaseGeometry(descriptor)` は、所有者が不要と確認した不変descriptorのキャッシュを個別破棄する。成功時true、未保持・未初期化(A)・Bのscene使用中はfalse。Aは描画呼出し間に永続sceneを保持しないため、呼出し側が全所有者・次回描画の参照を確認する。Bはsceneから旧meshが外れた後に再試行する。視界外のみを理由に呼び出さない。再描画時には通常のprepare/geometryForで再作成可能。GPU実メモリの即時回収は保証しない。既存の必須Renderer契約・描画ループ・boxは変更なし。
- メッシュA/Bの汎用照明APIは `setLighting({ambient:{color,intensity},directional:{color,intensity,direction}})` / `getLighting()`。完全置換・検証済み不変設定、方向は正規化、強度0〜16。初期値は白色環境光1・直接光0。実行中の設定変更はgeometry再生成なし。旧静的lighting設定は保護された既存検証契約としてのみ残し、描画に使わない。boxは対象外。
- 初期のボックス描画プロファイル（`RendererA.js`/`RendererB.js`と`RenderSnapshot.js`）もデモ用に維持しています。


- `LightingBackend.js` is the common WebGL shader/uniform and Three.js native light/material implementation. Application-owned textured surfaces use the renderer methods instead of defining a separate lighting formula.
- `SunDisplay.js` projects the directional-light vector at infinity. A shows a simple disc, B adds a soft halo. The direction and visibility follow the renderer's current lighting; no time/location policy is stored in Engine. Cast shadows are handled separately by the shared stencil shadow-volume pass; the celestial display does not generate map geometry.

- Mesh snapshot: optional `rotation` is a column-major 3×3 proper rotation (local X/Y/Z axes in render space), overriding legacy yaw. Optional camera `up` specifies view orientation. Both mesh backends and stencil volume extrusion use the same rotation; sky projection follows camera up. Physical horizon, atmosphere vertical, caster eligibility, box profile and game connections remain separate work.

- `RadiometricLight.js` / `LightingSettings.js`: 物理計算から得た非負の線形RGBを、全光源共通の露出係数で強度と正規化RGBへ分離する任意の照明入力経路。A/Bは線形値を直接受け取り、HEX経路は既存互換のため維持する。強度上限超過は黙って切り詰めず拒否する。分光からRGBへの変換、空間的な透過率、空・間接光、ゲーム接続は別工程。

- `SpectralColor.js`: Wyman et al. (2013) https://jcgt.org/published/0002/02/01/ のCIE 1931近似で波長別光をXYZへ積分する重みを事前生成し、線形sRGBへ変換する。既定440–680nm・24中点サンプル。負のRGBのクリップは明示的な表示操作。露出・白色順応・トーンマッピングは別契約。

- `SpectralTransmission.js`: 利用側が供給する積算密度テーブル・入射スペクトル・消散係数を分光積分し、露出・距離減衰を含まない線形RGBのRGBA32Fテクスチャへ変換する。角度×高度の配置、NEARESTと4点手動補間のGLSL参照関数を提供。遮蔽は球形近似の幾何で分離し、負RGBは補間後にクリップ。スペクトルごとに生成する。実GPUへのアップロード・能力検出・受光位置の変換・描画接続は未実装。補間は光学厚ではなくRGBに対する近似。

- `LightTransfer.js`: mesh A/B の任意API `setLightTransfer({table,vacuumRgb})` / `setLightTransfer(null)`。入射スペクトルの真空RGBに対する透過RGB比をfloatテクスチャ化し、既存の楕円体座標・遮蔽と接続して受光位置ごとに直接光と反射光へ適用する。光源は同じスペクトル形状、照明入力は未減衰の線形RGBを前提とする。相似楕円体を球形LUTへ写像する近似。float texture非対応はエラー、ゲーム接続・実GPU検証・空散乱・間接光は別工程。

- `PhysicalSky.js`: 利用側から任意方向の分光放射輝度を受け、全周の線形RGB floatテクスチャへ変換する。A/Bの任意API `setSkyRadiance({table,exposure})` で空背景と太陽・月の背景合成に接続。方位は周期補間、鉛直は方向余弦で補間。既定64×32、32KiB。生成は観測位置・光源条件変更時に利用側が管理。既存の表示トーン、恒星点描画、太陽・月の円盤色は別工程。実GPU・ゲーム接続・生成時間未検証。

- `DiffuseIrradiance.js`: 任意方向の線形RGB放射輝度を2次球面調和関数（9 RGB係数）に射影し、余弦積分した面照度を事前計算する。既存の物理空テクスチャを再利用可能。露出・材質反射・局所遮蔽・地面反射は含まない。低次近似の負値は最終評価でクリップ。GPU接続・ゲーム接続は別工程。

- `IndirectLight.js`: mesh A/B の任意API `setIndirectLight({coefficients,exposure})` / `setIndirectLight(null)`。9組の球面調和係数を面法線で評価し、Lambert反射の1/piと共通露出を適用する。直接光の影マスクとは独立。既存ambientを残すため物理経路はambientをゼロにすること。観測地点共通の近似で局所遮蔽・地面反射・実GPU・World接続は未対応。

- 恒星点描画は物理空が有効な場合に旧太陽高度依存の散乱・透過近似をバイパスし、物理空の放射輝度を背景合成・表示コントラストに使用する。恒星表示倍率を維持。恒星光の波長別大気透過は未接続、表示コントラストは暫定の視認性近似。旧モードは互換維持。

- 物理恒星描画は既存の透過LUTを共有し、観測地点の相似楕円体座標と星への方向からRGB透過比を求める。光源ごとのスペクトルLUTは未実装のため太陽基準の透過比を恒星にも適用する近似。恒星倍率・旧モードは維持。実GPU未検証。

- `DiscRadiance.js`: mesh A/Bの任意API `setDiscRadiance({sun:[r,g,b],moon:[r,g,b]})` / null。露出済み真空放射輝度（太陽表面・月面正入射）を共通透過LUTで視線ごとに減衰し物理空と合成。月の位相は面法線と入射方向で評価。物理モードでは旧固定円盤色と人工ハローをバイパス。見かけの拡大半径とは独立。World供給・実GPU未検証。

- `ObserverDisplay.js`: Devkit v3の観測者近似とGPU HDR表示関数をGraphicsへ移植。露出前線形RGBを入力し、測光・暗所色覚・白色順応・時間応答・共通GLSL表示変換を提供。暫定研究パラメータを維持。製品描画への接続、浮動小数HDR描画先、測光取得、既存露出の除去、Lambert直接光の整合、A/B実機検証は別工程。Devkitへの実行時依存なし。

- `HdrFrame.js`: 独立HDR基盤。線形放射輝度の数値格納倍率（観測者露出とは別）、RGBA32F+depth/stencilのWebGL1描画先、規則格子測光のCPU参照・GLSL、観測者状態管理と共通表示関数。既定64MiBの名目割当上限。float描画先非対応は明示エラー。格子測光は細い光源を取り逃す可能性あり。実際の測光パス・readback・A/B描画接続・MSAA・実機能力検証は未実装。既存Rendererは変更なし。

- `HdrPass.js`: WebGL1のHDR測光・最終表示パスを独立実装。32×18のfloat測光ターゲットからreadPixelsし、既定0.25秒間隔で測光、毎表示フレーム順応更新。入力格納倍率を除いて物理RGBを復元。GL状態復元、フィードバック拒否、明示dispose、VAO非対応時の制限を含む。実GPUのfloat readback・GLSL・状態復元は未検証。RGBA32Fへのブレンド、MSAA、Three.js状態キャッシュ、A/B本体描画の接続は別工程。測光は同期readPixelsであり停止時間は未計測。

- mesh A 任意API `setHdrObserver({inputExposure,white,interval})` / null。既定無効。完全な物理照明入力・ゼロambient・共通入力露出を要求。既存露出を数値格納倍率として保持し、最終表示で一度だけ除去。HDR時のみ直接Lambert 1/pi、sRGB材質の線形化、物理空・円盤の旧表示変換除去、点星を背景へ加算（従来の相対光量・点サイズの近似を保持）、GPU測光と最終表示。旧fog・sky guide・旧星テクスチャはHDR時対象外、発光強度は旧近似。RGBA32F+depth/stencil、EXT_float_blendを要求、MSAAなし、能力不足は明示エラー。World入力整合、B、Play接続、GLSL/実機未検証。WebGL1のpacked depth/stencilはコア機能なので非標準拡張名の要求を除去。

- mesh B 任意HDR APIをAと共通化。Three.js FloatType render target（depth/stencil、MSAAなし）、native測光と表示ShaderMaterial、物理直接光のLambert補正、従来grade・色変換・fogの除去、HDR背景シェーダー共通化。raw shadow pass後に描画先を再設定。切替時に材質・geometryキャッシュを再構築。旧モード既定。実GPU・Three.js状態復元・ブレンド・A/B材質一致は未検証。World/Play未接続。HDR時の霧・ガイドは暫定対象外。


- `HdrComposite.js`: 32bit HDR互換描画の独立基盤。RGBA32F二面・共有depth/stencil、36B/pxの公称予算（既定64MiB）、WebGL1/2割当、読み書き別identityとcommit/abort、順序を維持する非重複画面矩形集約、線形光の加算/straight alpha GLSL。float blend拡張不要。コピー・描画・GL状態管理は次工程、depth/stencilは合成中read-only。未知境界は単独、自己重複描画は別途分解が必要。Three.js接続、実GPU、Renderer A/Bは未変更。Devkit実行時依存なし。


- `HdrCompositePass.js`: WebGL1/2の色のみ全画面コピー（専用VAO、float32維持、固定blend無効）、順序付き集約の実行とcommit/abort。コピーで変更するGL状態を復元。描画callbackは自分のprogram/texture/vertex・depth test・stencil判定・cull等の状態を所有し、共有depth/stencilへの書込禁止、固定blend禁止、write texture参照禁止。事後検査は契約違反の一部を検出するが完全な隔離ではない。失敗時はフレーム全体を破棄すること。WebGL1はOES_vertex_array_objectを要求、WebGL2はnative VAO。GPU実機・GLSLコンパイル・Three.js状態cache・Renderer A/B接続は未検証。GLエラーの全件検査は行わず、context lossのみ明示検出。Devkit依存なし。


- Renderer A HDR接続初版: raw RGBA32F pairと共通copy/合成passに変更、EXT_float_blend要求撤去。空・円盤・不透明mesh・影再照明は直接書込、恒星は画面範囲で集約（深度不確実は単独）、透明/発光meshは自己重複を失わないよう三角形単位の個別合成。後者は高負荷の正確性優先の暫定経路。点範囲のGPU一致・float readback・GLSL・GL状態・実GPU未確認。旧描画既定、B/World/Play固定参照未変更。影pass後blend再無効化。64MiB公称上限維持。Devkit依存なし。


- Renderer B HDR接続初版: Three.js native FloatType二面に共有DepthStencilFormat depth textureを接続（WebGL1はWEBGL_depth_textureも必要）。色のみコピー、共通groupHdrDraws、恒星の画面範囲集約、透明/発光の三角形単位合成。固定float blend不要。既存影再照明は維持。64MiB公称上限、共有depth textureの実GPU互換性・Three.js状態管理・GLSL・float readback・性能は未検証。透明描画は高負荷の暫定経路。B native resource管理のためA raw pairとは別実装。World/Play固定参照未変更、Devkit依存なし。
