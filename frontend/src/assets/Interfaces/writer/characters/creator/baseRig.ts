// The measurements of the portrait builder's average adult that the starter set is drawn against, in the figure's units (x from 0 to 200 with the middle at 100, y down
// from the crown): the crown and the chin, the head's height and half width, the shoulders' half width and height, the neck's base and half width, and the eyes (their
// height, the distance of each from the middle and their half width), the brows, the nose, the mouth and the cheek. Taken from the portrait builder's rig when it was
// removed (C3c), so the starter set draws the same as before.
export const BASE_RIG = {
  top: 31, chin: 123, H: 92, W: 33.12, S: 86, shoulderY: 161, neckBase: 149, neck: 16.56,
  eyeY: 77, eyeCX: 13.9104, eyeHW: 6.789599999999999, browY: 70.1, noseY: 96.78, mouthY: 105.06, cheek: 33.12,
} as const
