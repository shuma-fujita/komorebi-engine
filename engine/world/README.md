# World Engine

空間・物体状態・移動・衝突を担当。既存の平面運動・衝突・Entity/Component/Scene管理をそのまま移管。描画や入力Engineへの直接依存なし。CameraRelativeMovementは渡されたyawと入力値から移動量を計算する純粋関数。

旧統合試作CoreとEngine.jsは廃止。球面・重力の新規実装は別工程。

`npm test` で既存移動・衝突契約を検証する。

座標: `coordinates/local-frame.js` は原点と直交単位軸（既存のeast/up/southキー）を受け取り、位置・方向をローカルと世界座標間で変換する。惑星やUniverseへの依存なし。球面地表の実装変更は別工程。

- Core: ゲーム互換の入力`{x,y}`と60Hz基準フレーム単位`dtFrames`を受け取ります。回転の新規押下は0.14 rad、継続回転は0.025 rad/フレーム、移動量は0.095単位/フレーム（現行ゲーム設定）。
- Collision: 半径付きキャラクターと矩形/円の障害物を使い、細かいステップで移動判定して壁沿い移動を可能にします。
