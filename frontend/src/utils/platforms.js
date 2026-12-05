export const PLATFORMS = {
  leetcode: {
    id: 'leetcode',
    label: 'LeetCode',
    short: 'LC',
    homeUrl: 'https://leetcode.com/problemset/',
    badgeClass: 'bg-[#ffa116]/15 text-[#ffa116] border border-[#ffa116]/35',
    activeTabClass: 'border-[#ffa116] bg-[#ffa116]/10 text-[#ffa116]',
    dotColor: 'bg-[#ffa116]',
  },
  hackerrank: {
    id: 'hackerrank',
    label: 'HackerRank',
    short: 'HR',
    homeUrl: 'https://www.hackerrank.com/domains/algorithms',
    badgeClass: 'bg-[#00ea64]/15 text-[#00ea64] border border-[#00ea64]/35',
    activeTabClass: 'border-[#00ea64] bg-[#00ea64]/10 text-[#00ea64]',
    dotColor: 'bg-[#00ea64]',
  },
  codeforces: {
    id: 'codeforces',
    label: 'Codeforces',
    short: 'CF',
    homeUrl: 'https://codeforces.com/problemset',
    badgeClass: 'bg-[#58a6ff]/15 text-[#58a6ff] border border-[#58a6ff]/35',
    activeTabClass: 'border-[#58a6ff] bg-[#58a6ff]/10 text-[#58a6ff]',
    dotColor: 'bg-[#58a6ff]',
  },
};

export function getPlatformMeta(platform) {
  const key = (platform || 'leetcode').toLowerCase();
  return PLATFORMS[key] || PLATFORMS.leetcode;
}

export function getProblemRefLabel(problem) {
  const plat = (problem?.platform || 'leetcode').toLowerCase();
  if (problem?.platform_ref) {
    return plat === 'leetcode' ? `#${problem.platform_ref}` : problem.platform_ref;
  }
  if (problem?.lc_number) {
    return `#${problem.lc_number}`;
  }
  return '';
}
