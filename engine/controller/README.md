# Controller Engine

汎用入力の取得・正規化。InputManager、TouchStick、DualStickAdapterを旧3dから移管。World・Graphics・Universeやゲーム固有仕様に依存しない。スワイプ・ピンチ・スクロール抑止の共通化は別工程。

`npm test` で既存入力契約を検証する。

- Input: 右を +X、下を +Y。移動スティックは放射状デッドゾーン、カメラスティックは軸ごとのデッドゾーン（標準0.06）。

- `SwipeInertia`: 汎用2次元スワイプの終端速度・閾値・指数減衰による移動量。呼び出し側が座標・単調時刻(ms)を渡し、開始・キャンセル・複数指遷移で解除する。カメラやゲームに依存しない。
