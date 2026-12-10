# Graphics Engine

カメラ、描画スナップショット、WebGL/Three.js描画、材質・発光・照明・影・大気・天体表示、深度精度を担当。旧3d/camera・rendererの実装を同一blobで移管。World・Controller・Universeへの直接依存なし。Three.jsの外部参照は従来どおり。天体の位置・光源等は利用側から渡す。旧3dは一時互換exportのみ。`npm test` で既存描画契約を検証する。カメラと入力の統合テストは旧3dに保持。
