// Display-only gains; do not alter source lighting or observed flux.
export function displayGain(value){if(!Number.isFinite(value)||value<0)throw new RangeError('Invalid display gain');return Math.min(10,value);}
