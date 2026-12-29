// cheerio-select 2 and css-select 5 still expect the domutils 3 isTag re-export.
// Remove this adapter when both consumers support domutils 4.
module.exports = { ...require('domutils-v4'), isTag: require('domhandler').isTag };
