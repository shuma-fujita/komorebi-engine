# Komorebi Engine

独立した4領域の汎用Engine。ゲーム固有のデータ・ルール・接続は利用側が担当する。

- [Universe](engine/universe/README.md)：天体・天体固有情報
- [World](engine/world/README.md)：空間・座標・運動・衝突
- [Graphics](engine/graphics/README.md)：カメラ・描画・深度精度
- [Controller](engine/controller/README.md)：入力取得・正規化

旧 engine/3d と旧WGS84互換ファサードを廃止。球面座標計算はWorldへ移管し、Universeは地球形状定数を保持する。旧試作Core・統合デモ・互換性テストはGit履歴に保持。旧Komorebiリポジトリは変更しない。

各領域の npm test とルートの node --test tests/*.test.mjs で単体・連携契約を検証する。専用Labは新設しない。利用側の固定参照更新と実機確認は別工程。
