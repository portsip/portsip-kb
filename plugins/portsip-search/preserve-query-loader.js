// EasyOps 0.55.3 runs its URL-highlight effect on a timer, even if there
// are no URL keywords. With cached chunks the timer can fire *after* the
// first real keystrokes or after autocomplete has already opened.
// Leave article highlighting intact, but never reset an active user's input.
// Fail closed when upgrading the pinned theme instead of patching unrelated code.
module.exports = function preserveQuery(source) {
  const reset = 'setInputValue(keywords.join(" "));';
  if (source.split(reset).length !== 2 ||
      !source.includes('search.current?.autocomplete.setVal(keywords.join(" "));')) {
    throw new Error('Review the EasyOps SearchBar highlight effect before upgrading');
  }
  return source.replace(reset, `
            if (searchBarRef.current && document.activeElement === searchBarRef.current) return;
            ${reset}`);
};
