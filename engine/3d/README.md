# Komorebi Engine

Komorebi 3Dで検証した、ブラウザ用の再利用可能な3Dエンジン基盤です。**`engine/3d/`は現在`main`ブランチに正式配置済み**です。

## アーキテクチャ

エンジンはゲーム固有の家・木・ハムスターの情報を持ちません。ゲーム側がフィールド・障害物・シーンメッシュを組み立て、Engineの共通APIへ渡します。

| 領域 | 主なモジュール | 役割 |
| --- | --- | --- |
| 入力 | `input/InputManager.js`、`DualStickAdapter.js`、`TouchStick.js` | 2本のタッチスティック・回転ボタン・入力解除 |
| カメラ | `camera/FollowCameraRig.js`、`CameraState.js` | カメラ回転、ピッチ制限、追従、視点姿勢 |
| コア | `core/CharacterMotionCore2D.js` | キャラクター座標・方向・回転・移動・リセット |
| 衝突 | `collision/GroundBounds.js`、`CollisionWorld2D.js` | X/Z境界、矩形・円の当たり判定、壁沿い移動 |
| 描画 | `renderer/RendererFactory.js`、`MeshRendererA.js`、`MeshRendererB.js` | WebGL1またはThree.jsの交換可能な描画 |
| 描画データ | `renderer/MeshRenderSnapshot.js` | A/Bが同じフレーム状態を扱うための不変スナップショット |
| 拡張基盤 | `scene/`、`entity/`、`component/`、`Engine.js` | 将来のゲーム再利用に向けた基礎コンポーネント |

## 入出力の規約

- Input: 右を +X、下を +Y。移動スティックは放射状デッドゾーン、カメラスティックは軸ごとのデッドゾーン（標準0.06）。
- Core: ゲーム互換の入力`{x,y}`と60Hz基準フレーム単位`dtFrames`を受け取ります。回転の新規押下は0.14 rad、継続回転は0.025 rad/フレーム、移動量は0.095単位/フレーム（現行ゲーム設定）。
- Collision: 半径付きキャラクターと矩形/円の障害物を使い、細かいステップで移動判定して壁沿い移動を可能にします。
- Renderer: `createRenderer("A" | "B", {profile:"mesh"})` でメッシュ描画。APIは`initialize({canvas})`、`render(snapshot)`、`resize()`、`dispose()`です。
- メッシュA/Bの任意API `releaseGeometry(descriptor)` は、所有者が不要と確認した不変descriptorのキャッシュを個別破棄する。成功時true、未保持・未初期化(A)・Bのscene使用中はfalse。Aは描画呼出し間に永続sceneを保持しないため、呼出し側が全所有者・次回描画の参照を確認する。Bはsceneから旧meshが外れた後に再試行する。視界外のみを理由に呼び出さない。再描画時には通常のprepare/geometryForで再作成可能。GPU実メモリの即時回収は保証しない。既存の必須Renderer契約・描画ループ・boxは変更なし。
- メッシュA/Bの汎用照明APIは `setLighting({ambient:{color,intensity},directional:{color,intensity,direction}})` / `getLighting()`。完全置換・検証済み不変設定、方向は正規化、強度0〜16。初期値は白色環境光1・直接光0。実行中の設定変更はgeometry再生成なし。旧静的lighting設定は保護された既存検証契約としてのみ残し、描画に使わない。boxは対象外。
- 初期のボックス描画プロファイル（`RendererA.js`/`RendererB.js`と`RenderSnapshot.js`）もデモ用に維持しています。
- ゲームの家・木・階段・屋内判定・シーン生成ロジックは`komorebi3d/`側です。

## 対象ゲームとテスト

**Komorebi 3D v0.7 — Engine main統合版**（v0.7のテストHTMLは整理済みで、このリポジトリにはありません。現在の開発版は **[dev.html](https://shuma-fujita.github.io/komorebi/komorebi3d/dev.html)**）

2026-11-08：iPhone Safariでユーザー実機テスト **PASS**。Input、Camera、Renderer、Core、Collisionの統合版。

Node.jsユニットテストは次のコマンドを使用します。

```sh
cd engine/3d
npm test
```

`tests/`には入力、カメラ、衝突、Core、描画契約のテストがあります。`demos/`には過去の機能別デモを残しています。ユニットテストとソース静的確認は、実機Safariでの描画を代替しません。

## 今後の課題

シーン管理の本格統合、テクスチャ・アセット管理・シリアライズ、より広範なレンダリング機能、CI、自動化されたブラウザテストなどは今後の開発対象です。現段階では、最初の製品`Komorebi 3D`を動かす共通基盤の統合が完了しています。

### Mesh lighting and sun

- `LightingBackend.js` is the common WebGL shader/uniform and Three.js native light/material implementation. Application-owned textured surfaces use the renderer methods instead of defining a separate lighting formula.
- `SunDisplay.js` projects the directional-light vector at infinity. A shows a simple disc, B adds a soft halo. The direction and visibility follow the renderer's current lighting; no time/location policy is stored in Engine. Cast shadows are handled separately by the shared stencil shadow-volume pass; the celestial display does not generate map geometry.
