# Komorebi Engine

Komorebiの汎用Engine基盤。旧 [Komorebi](https://github.com/shuma-fujita/komorebi) から段階移行する。

目標構成：Universe（orbit）、World（globe）、Graphics（monitor）、Controller（gamepad-2）。初回移行は既存の `engine/3d/` と `engine/universe/` の構造を維持し、再編は別工程とする。

深度精度: renderer/AdaptiveNearPlane.js はカメラと呼び出し側の高度ポリシー・保護球からnearを決める汎用描画処理。将来Graphicsへ移管。ゲーム固有寸法・地物配置・カメラ操作はEngineに持ち込まない。

## 4領域への段階移行

Controllerの既存入力3クラスを独立領域へ移管。旧パスは同一実装への互換exportとして保持。深度精度共通化はユーザー実機PASS済み。次はWorld、Graphics、Universeの境界整理。全体移行後に利用側の固定参照を更新し実機検証、旧3d廃止はその後。性能評価・専用Labなし。

World分離: 衝突・移動・物体/シーン管理8モジュールを独立領域へ移管。旧Coreはカメラ混在の統合試作として互換領域に保留。Controller分離Actions成功（48536704430）。次はGraphics分離。

Graphics分離: camera/ と renderer/ の全24モジュールを同一Git blobで移管。旧パスは互換export、既存描画テストはGraphicsに移管し旧テスト入口も維持。World分離Actions成功（48537162073）。次はUniverse境界整理。

Universe境界整理: 地球固有のWGS84・基準軸はUniverse、任意直交座標の変換はWorld。旧WGS84 APIは一時互換ファサード。既存統合テスト全件維持、各領域単独テスト追加。Graphics分離Actions成功（48537633212）。次は利用側再接続。
