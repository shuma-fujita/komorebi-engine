# World Engine

空間・物体状態・移動・衝突を担当。既存の平面運動・衝突・Entity/Component/Scene管理をそのまま移管。描画や入力Engineへの直接依存なし。CameraRelativeMovementは渡されたyawと入力値から移動量を計算する純粋関数。

旧統合試作CoreとEngine.jsは廃止。球面・重力の新規実装は別工程。

`npm test` で既存移動・衝突契約を検証する。

座標: `coordinates/local-frame.js` は原点と直交単位軸（既存のeast/up/southキー）を受け取り、位置・方向をローカルと世界座標間で変換する。惑星やUniverseへの依存なし。`coordinates/ellipsoid.js` は利用側から赤道半径・扁平率を受け取り、緯度経度・楕円体高と天体固定直交座標の相互変換、地表法線、東・上・南の基準軸を倍精度で計算する。Universeへの直接依存なし。物体配置・球面運動への接続は別工程。

共通姿勢: `coordinates/surface-frame.js` は地表基準の位置・姿勢を作り、任意のローカル姿勢を合成する。`local-frame.js` の `frameToLocal` / `frameToWorld` は基準座標間で位置と3軸を一緒に変換する。物体の種類・ID・登録は不要。軸は直交単位軸を前提とし、地表への固定は利用側が選ぶ。自由運動・重力・描画への接続は後工程。

- Core: ゲーム互換の入力`{x,y}`と60Hz基準フレーム単位`dtFrames`を受け取ります。回転の新規押下は0.14 rad、継続回転は0.025 rad/フレーム、移動量は0.095単位/フレーム（現行ゲーム設定）。
- Collision: 半径付きキャラクターと矩形/円の障害物を使い、細かいステップで移動判定して壁沿い移動を可能にします。

- `coordinates/ellipsoid-surface-chart.js`: 任意の楕円体と基準座標を受け取り、局所X/Zに対応する地表Yと局所高さを計算する。地図のタイル投影・三角形細分化・地物生成は利用側の責務。高さオフセットは局所Y方向であり、厳密な楕円体高とは区別する。
