'use strict';

// Each sign follows the corresponding road point in the district artwork.
const vgaDistrictExits = {
  west: [
    ['main','ring-west','east'],
  ],
  main: [
    ['west','west-ne','west'],
    ['campus','campus-link','north'],
    ['retail','retail-nw','east'],
    ['night','south-sw','south','west road'],
    ['night','south-se','south','east road'],
  ],
  night: [
    ['main','main-sw','north','west road'],
    ['main','main-se','north','east road'],
    ['industry','industry-corner','east'],
  ],
  campus: [
    ['main','main-campus','south'],
  ],
  retail: [
    ['main','ring-east','west'],
    ['industry','industry-upper-west','south'],
  ],
  industry: [
    ['retail','retail-freight','north'],
    ['night','south-se','west'],
  ],
};

function createVgaDistrictLinks({mapWorld, geometry, districts, title, overlay, setView, canBrowse, mapY = (id,y)=>y}) {
  const signs = document.createElement('nav');
  signs.className = 'vga-district-links';
  signs.setAttribute('aria-label','Connected districts');
  title.tabIndex = -1;
  mapWorld.append(signs);

  function positionSigns() {
    if (!overlay || overlay.hidden) return;
    const controls=[...overlay.children].map(group=>group.getBoundingClientRect());
    const gap=4;
    for (const sign of signs.children) {
      sign.style.removeProperty('--district-sign-offset');
      const {left,right,top,bottom}=sign.getBoundingClientRect();
      let offset=0;
      for (const control of controls) {
        if (left>=control.right+gap || right<=control.left-gap || bottom<=control.top-gap) continue;
        offset=Math.max(offset,control.bottom+gap-top);
      }
      if (offset) sign.style.setProperty('--district-sign-offset',`${offset}px`);
    }
  }

  if (overlay) {
    const observer=new ResizeObserver(positionSigns);
    observer.observe(mapWorld);
    for (const group of overlay.children) observer.observe(group);
  }

  return id => {
    const exits = vgaDistrictExits[id] ?? [];
    signs.hidden = !exits.length;
    signs.replaceChildren(...exits.map(([destination,point,side,approach]) => {
      const [x,y] = geometry[id].points[point];
      const lateral = side==='east' || side==='west';
      const nearBottom = lateral && y>=80;
      const name = districts.find(district=>district.id===destination).name;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'vga-district-link';
      button.dataset.side = side;
      button.dataset.destination = destination;
      button.dataset.road = point;
      button.dataset.edgeRow = side==='south' || nearBottom ? 'bottom' : 'top';
      button.toggleAttribute('data-near-bottom',nearBottom);
      button.style.setProperty('--exit-position',`${lateral ? mapY(id,y) : x}%`);
      button.setAttribute('aria-label',`Show ${name}${approach ? ` via the ${approach}` : ''}`);
      button.textContent = name;
      button.addEventListener('click',() => {
        if (!canBrowse()) return;
        setView(destination);
        title.focus({preventScroll:true});
      });
      return button;
    }));
    positionSigns();
  };
}
