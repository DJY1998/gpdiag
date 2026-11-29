'use strict';

const simulator = new CircleSimulator(document.querySelector('#simulator'));
const toggle = document.querySelector('#angleToggle');
toggle.addEventListener('change', () => simulator.setValuesVisible(toggle.checked));
document.querySelector('#resetButton').addEventListener('click', () => {
  toggle.checked = false;
  simulator.reset();
});
