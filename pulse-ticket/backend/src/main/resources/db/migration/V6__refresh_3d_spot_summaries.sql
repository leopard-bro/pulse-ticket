-- PulseTicket V6: Refresh scenic spot summaries & initial seeded comments
-- to align with the 3D virtual cultural tourism pass model (removing legacy
-- offline-only phrases like 周一闭馆 / 一人一证 / 扫码入园 / 分时预约).

UPDATE t_scenic_spot
SET summary = '明清两代皇家宫殿建筑群，世界文化遗产。支持高精 Web3D 中轴线实景漫游（午门至保和殿），本人账号购票后不限时段随时畅游。'
WHERE code = 'PALACE_MUSEUM';

UPDATE t_scenic_spot
SET summary = '代表国家收藏、研究、展示、阐释中华文化代表性物证的最高历史文化艺术殿堂。支持本人账号免费领取数字参观通票，线上 3D 展馆正在筹备中。'
WHERE code = 'NATIONAL_MUSEUM';

UPDATE t_scenic_spot
SET summary = '中国三大博物馆之一，一院六馆格局（历史馆、特展馆、数字馆、艺术馆、非遗馆、民国馆）。支持本人账号购票收藏数字通票，线上 3D 展馆正在筹备中。'
WHERE code = 'NANJING_MUSEUM';

UPDATE t_scenic_spot
SET summary = '展现古蜀文明青铜神树、纵目面具与黄金权杖的专题博物馆。支持高精 Web3D 展厅沉浸式漫游与文物近距观览，本人账号购票后全天候随时畅游。'
WHERE code = 'SANXINGDUI_MUSEUM';

-- Refresh initial demo comments if they still contain legacy offline-ticketing copy
UPDATE t_spot_comment
SET content = '从午门一路漫步到太和殿、保和殿非常震撼！全景鸟瞰和黄昏光影模式很有沉浸感，买完数字通票随时就能进 3D 逛。'
WHERE content LIKE '%上午场 8:30 从午门入园%' OR content LIKE '%扫码进门%';

UPDATE t_spot_comment
SET content = '感谢好评！温馨提示：本场馆 3D 虚拟实景全天候开放，本人账号购票后不限时段随时畅游，推荐体验全景鸟瞰与地标瞬移导览。'
WHERE content LIKE '%周一常规闭馆%' OR content LIKE '%常用出行人%';

UPDATE t_spot_comment
SET content = '3D 展厅烘焙光影绝美！青铜神树、纵目面具和黄金面具近距离观览太震撼了，点击金色浮标还能查看详细文物讲解。'
WHERE content LIKE '%建议下午场避开早高峰%';
