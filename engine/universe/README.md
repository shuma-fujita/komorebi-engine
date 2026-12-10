# Universe Engine

地球・宇宙に関する独立した計算モジュール。WGS84座標変換、局所座標系、地表面法線、将来の地球自転・公転および太陽・月・恒星の計算を担当する。ゲーム固有データやWebGL/Three.jsには依存しない。

## 7-B: WGS84座標基盤

`coordinates/wgs84.js` は外部依存のないES module。緯度・経度は度（緯度±90、経度±180）、高さ・距離はm、楕円体高0mを基準とする。標高モデル・地形・地球の回転は未実装。

- `WGS84`: 長半径、短半径、扁平率、第一離心率の二乗。
- `geodeticToEcef` / `ecefToGeodetic`: {latitude,longitude,height} と地球固定直交座標 {x,y,z} の相互変換。逆変換は地表近傍・外部向けで、深部は対象外。極の経度は任意（軸上では0）。
- `surfaceNormal`: 地理緯度・経度に対する単位楕円体法線（ECEF）。重力の下方向はその逆。
- `createLocalFrame`: 基準地点のECEF原点と東・上・南の単位軸。不変オブジェクト。
- `ecefToLocal` / `localToEcef`: 位置変換。ローカルは右手系、+X東、+Y上、+Z南。
- `ecefVectorToLocal` / `localVectorToEcef`: 方向ベクトル変換（原点の平行移動なし）。
- `geodeticToLocal` / `localToGeodetic`: 上記を組み合わせた位置変換。

座標計算は倍精度。描画に巨大なECEF座標を直接渡さず、局所座標を使用する。フレームを変更する場合は共通ECEFを経由する。地図生成・固定Engine・時計にはまだ接続しない。

```sh
cd engine/universe
npm test
```

基準点、緯度経度高さの往復、局所座標の向き、曲率、異なる原点の整合、入力検証をテストする。
