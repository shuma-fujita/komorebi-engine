# Komorebi Engine

再利用可能な独立機能群を管理する。

- [3D Engine](3d/README.md)：入力・移動・衝突・カメラ・描画・照明などの汎用3D基盤。
- [Universe Engine](universe/README.md)：WGS84座標・地球および天体モデル（開発予定）。

両者は独立利用可能とし、ゲーム固有の地図・資材・UI・ルールは `komorebi3d/` 側に置く。固定CDN参照の切替は別工程で行う。

- [Controller Engine](controller/README.md)：独立した入力取得・正規化。旧3d/inputから互換exportを提供。

- [World Engine](world/README.md)：独立した空間・物体・運動・衝突管理。旧3dから互換exportを提供。

- [Graphics Engine](graphics/README.md)：カメラ・描画・照明・深度精度。旧3dから互換exportを提供。

Universe/Worldの座標境界: Universeは天体固有の形状・基準軸を供給し、Worldはその軸を使うローカル変換を担当。旧WGS84入口のみ一時互換接続。
