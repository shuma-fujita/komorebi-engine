# World Engine

空間・物体状態・移動・衝突を担当。既存の平面運動・衝突・Entity/Component/Scene管理をそのまま移管。描画や入力Engineへの直接依存なし。CameraRelativeMovementは渡されたyawと入力値から移動量を計算する純粋関数。

旧Core.jsはカメラ状態とプレイヤー状態を混在させる統合試作のため、Engine.jsとともに旧3dの互換領域に残す。新Worldの標準基盤には採用しない。既存API・テストは廃止判断まで維持する。地球ローカル座標の責務整理はUniverse工程、球面・重力の新規実装は別工程。

`npm test` で既存移動・衝突契約を検証する。

座標: `coordinates/local-frame.js` は原点と直交単位軸（既存のeast/up/southキー）を受け取り、位置・方向をローカルと世界座標間で変換する。惑星やUniverseへの依存なし。球面地表の実装変更は別工程。
