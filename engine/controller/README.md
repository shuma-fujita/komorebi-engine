# Controller Engine

汎用入力の取得・正規化。InputManager、TouchStick、DualStickAdapterを旧3dから移管。World・Graphics・Universeやゲーム固有仕様に依存しない。既存3d/inputは一時的な互換export。スワイプ・ピンチ・スクロール抑止の共通化は別工程。

`npm test` で既存入力契約を検証する。
