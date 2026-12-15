function installSettingsSearch(page) {
  const input=page.querySelector('input[type="search"]');
  const groups=[...page.querySelectorAll('[data-settings-group]')];
  const empty=page.querySelector('.phone-settings-empty');
  input.addEventListener('input',()=>{
    const terms=input.value.toLowerCase().split('*').map(term=>term.trim().replace(/\s+/g,' ')).filter(Boolean);
    const matches=text=>{
      const value=text.toLowerCase().replace(/\s+/g,' ');
      let start=0;
      for (const term of terms) {
        const index=value.indexOf(term,start);
        if (index===-1) return false;
        start=index+term.length;
      }
      return true;
    };
    for (const group of groups) {
      const headingMatches=matches(group.querySelector('h3').textContent);
      const rows=[...group.querySelectorAll('[data-setting]')];
      for (const row of rows) row.hidden=!headingMatches && !matches(row.textContent);
      group.hidden=rows.every(row=>row.hidden);
    }
    empty.hidden=groups.some(group=>!group.hidden);
    page.closest('.phone-screen').scrollTop=0;
  });
}
