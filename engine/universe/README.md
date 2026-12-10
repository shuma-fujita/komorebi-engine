# Universe Engine

天体の形状・質量・位置・自転・公転などの情報を担当する。

`coordinates/earth-wgs84.js` は地球のWGS84形状定数の正本。座標計算はWorld Engineが担当し、利用側が形状情報を渡す。Engine間の直接依存は作らない。

`npm test` で地球形状の契約を検証する。
