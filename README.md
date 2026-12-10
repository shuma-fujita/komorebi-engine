# Komorebi Engine

Komorebiの汎用Engine基盤。旧 [Komorebi](https://github.com/shuma-fujita/komorebi) から段階移行する。

目標構成：Universe（orbit）、World（globe）、Graphics（monitor）、Controller（gamepad-2）。初回移行は既存の `engine/3d/` と `engine/universe/` の構造を維持し、再編は別工程とする。

深度精度: renderer/AdaptiveNearPlane.js はカメラと呼び出し側の高度ポリシー・保護球からnearを決める汎用描画処理。将来Graphicsへ移管。ゲーム固有寸法・地物配置・カメラ操作はEngineに持ち込まない。
