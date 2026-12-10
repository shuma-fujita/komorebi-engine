# Controller Engine

汎用入力の取得・正規化。InputManager、TouchStick、DualStickAdapterを旧3dから移管。World・Graphics・Universeやゲーム固有仕様に依存しない。スワイプ・ピンチ・スクロール抑止の共通化は別工程。

`npm test` で既存入力契約を検証する。

- Input: 右を +X、下を +Y。移動スティックは放射状デッドゾーン、カメラスティックは軸ごとのデッドゾーン（標準0.06）。
