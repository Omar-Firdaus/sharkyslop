var POOL = {
  halfX: 1.0,
  halfZ: 1.0,
  height: 1.0,
  tilesPerUnit: 1.0,
  texelsPerUnit: 128,
  get simSize() {
    return Math.round(Math.max(this.halfX, this.halfZ) * 2 * this.texelsPerUnit);
  },
  get maxHalf() {
    return Math.max(this.halfX, this.halfZ);
  }
};
