const groupedCurrency = new Intl.NumberFormat('en-CA',{
  style:'currency',currency:'CAD',currencyDisplay:'narrowSymbol',
})

export function money(cents:number,{grouped = false} = {}) {
  const amount = cents / 100
  return grouped ? groupedCurrency.format(amount) : '$' + amount.toFixed(2)
}
