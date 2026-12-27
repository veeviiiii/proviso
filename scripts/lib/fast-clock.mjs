// Test only: makes the app's clock run 40 times faster.
const start = Date.now();
const now = Date.now.bind(Date);
Date.now = () => start + (now() - start) * 40;
