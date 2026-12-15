'use strict';

function primeDeliveryBlock() {
  return packageOrderTurnBlock() || deliveryBlock('prime-delivery');
}

function primeDeliveryCategory(item) {
  if (item.kind==='phone') return 'Phones';
  if (item.bikeUnits || item.scooterBreakChance) return 'Bikes & scooters';
  if (item.kind==='appliance') return ['tv','computer'].includes(item.slot)?'TVs & computers':'Appliances';
  return 'Other gear';
}

function renderPrimeDelivery(focusItem=null) {
  const dialog=$('prime-delivery-dialog');
  const filter=$('prime-delivery-category');
  const list=$('prime-delivery-items');
  const scrollArea=list.closest('.phone-delivery-body');
  const scrollTop=scrollArea.scrollTop;
  const player=state;
  const week=player.week;
  const active=()=>dialog.open && state===player && state.week===week && !primeDeliveryBlock();
  const unavailable=primeDeliveryBlock();
  $('prime-delivery-cash').textContent=`Cash ${money(state.cash)}`;
  const park=state.home===housingRules.parkHome;
  const showOdds=showStatInfo();
  const risk=park || state.home==='slum' || showOdds?packageDeliveryRiskText(state.home,showOdds):'';
  const showInfo=$('show-comprehensive-info').checked;
  $('prime-delivery-context').textContent=[
    unavailable,
    `Next week · ${fullName(state.home)}`,
    packageDeliveryFeeText('prime-delivery'),
    showInfo?'Your prepayment is refunded if your address changes or Fulfillment #4 closes.':'',
    showInfo?'Each package ships separately. Extra copies are stored in My Belongings.':'',
    risk,
    park?'Appliances can be used after you move into a powered home.':''
  ].filter(Boolean).join('\n');

  const pendingCounts=new Map();
  for (const {item} of state.packageOrders) pendingCounts.set(item.id,(pendingCounts.get(item.id)??0)+1);
  let focusTarget;
  const items=Array.from(deliveryItems.values()).filter(({item})=>
    filter.value==='All' || primeDeliveryCategory(item)===filter.value).map(entry=>{
    const {item,venue}=entry;
    const quote=deliveryQuote(item,'prime-delivery');
    const blocked=unavailable || packagePurchaseBlock('prime-delivery',quote.price);
    const card=document.createElement('article');
    card.className='food-delivery-item';
    card.dataset.item=item.id;
    card.dataset.venue=venue;
    card.dataset.category=primeDeliveryCategory(item);

    const headingGroup=document.createElement('div');
    headingGroup.className='food-delivery-item-heading';
    const title=document.createElement('div');
    title.className='food-delivery-item-title';
    const heading=document.createElement('h3');
    heading.textContent=item.name;
    heading.tabIndex=-1;
    const detail=document.createElement('p');
    detail.className='food-delivery-item-meta';
    detail.textContent=fullName(venue);
    title.append(heading,detail);
    const count=pendingCounts.get(item.id);
    const pendingId=`prime-pending-${item.id}`;
    if (count) {
      const pending=document.createElement('p');
      pending.className='prime-pending-count';
      pending.id=pendingId;
      pending.textContent=`${count} pending ${count===1?'delivery':'deliveries'}`;
      title.append(pending);
      heading.setAttribute('aria-describedby',pendingId);
    }
    headingGroup.append(phoneDeliveryArtwork(entry,'prime-parcel-icon'),title);

    const terms=document.createElement('p');
    terms.className='food-delivery-terms';
    terms.textContent=`${money(quote.itemPrice)} online price · ${money(quote.fee)} shipping`;
    card.append(headingGroup,terms);
    if (showInfo && item.description) {
      const description=document.createElement('p');
      description.className='subtext';
      description.textContent=item.description;
      card.append(description);
    }
    if (blocked && blocked!==unavailable) {
      const warning=document.createElement('p');
      warning.className='food-delivery-warning';
      warning.textContent=blocked;
      card.append(warning);
    }

    const choice=document.createElement('div');
    choice.className='food-delivery-choice';
    const price=document.createElement('p');
    price.className='food-delivery-quote';
    price.textContent=money(quote.price);
    const order=document.createElement('button');
    order.type='button';
    order.className='action';
    order.textContent=count?'Order another':'Order';
    order.setAttribute('aria-label',`${order.textContent} ${item.name}`);
    if (count) order.setAttribute('aria-describedby',pendingId);
    order.disabled=Boolean(blocked);
    if (item===focusItem) focusTarget=order.disabled?heading:order;
    order.addEventListener('click',()=>{
      if (!order.isConnected || !active() || !placePackageOrder('prime-delivery',venue,item)) return;
      render();
      if (active()) renderPrimeDelivery(item);
    });
    choice.append(price,order);
    card.append(choice);
    return card;
  });
  list.replaceChildren(...items);
  if (focusTarget) {
    focusTarget.focus({preventScroll:true});
    scrollArea.scrollTop=scrollTop;
  }
}

function openPrimeDelivery() {
  const dialog=$('prime-delivery-dialog');
  if (dialog.open || !$('game-phone').open || primeDeliveryBlock()) return;
  $('prime-delivery-category').value='All';
  renderPrimeDelivery();
  dialog.showModal();
}

function initPrimeDelivery() {
  const dialog=$('prime-delivery-dialog');
  for (const id of ['prime-delivery-category','show-comprehensive-info']) {
    $(id).addEventListener('change',()=>{
      if (dialog.open) renderPrimeDelivery();
    });
  }
}
