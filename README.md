# Komorebi Engine

独立した4領域の汎用Engine。ゲーム固有のデータ・ルール・接続は利用側が担当する。

- [Universe](engine/universe/README.md)：天体・地球座標
- [World](engine/world/README.md)：空間・運動・衝突
- [Graphics](engine/graphics/README.md)：カメラ・描画・深度精度
- [Controller](engine/controller/README.md)：入力取得・正規化

旧 engine/3d と旧WGS84互換ファサードを廃止。正式モジュールの実装は変更しない。旧試作Core・統合デモ・互換性テストはGit履歴に保持。旧Komorebiリポジトリは変更しない。

各領域の npm test とルートの node --test tests/*.test.mjs で単体・連携契約を検証する。専用Labは新設しない。利用側の固定参照更新と実機確認は別工程。
