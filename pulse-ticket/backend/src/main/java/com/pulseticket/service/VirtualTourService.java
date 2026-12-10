package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.domain.entity.ETicket;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.enums.TimeSlot;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.VirtualTourAccessVO;
import com.pulseticket.domain.vo.VirtualTourAccessVO.HotspotVO;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.mapper.ETicketMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * Ticket-gated 3D Virtual Scenic Spot authorization & scene metadata catalog.
 * Designed with a scene registry keyed by ScenicSpot.code so additional spots
 * (NATIONAL_MUSEUM, NANJING_MUSEUM, SANXINGDUI_MUSEUM) can be enabled incrementally.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class VirtualTourService {

    public static final String SCENE_PALACE_MUSEUM = "PALACE_MUSEUM";
    public static final String SCENE_NATIONAL_MUSEUM = "NATIONAL_MUSEUM";
    public static final String SCENE_SANXINGDUI_MUSEUM = "SANXINGDUI_MUSEUM";
    public static final String ACCESS_TICKET_HOLDER = "TICKET_HOLDER";
    public static final String ACCESS_ADMIN_PREVIEW = "ADMIN_PREVIEW";

    private record SceneDefinition(
            String sceneCode,
            String title,
            String subtitle,
            String customModelUrl,
            List<HotspotVO> hotspots
    ) {}

    private static final Map<String, SceneDefinition> SCENE_CATALOG = Map.of(
            SCENE_PALACE_MUSEUM, new SceneDefinition(
                    SCENE_PALACE_MUSEUM,
                    "紫禁城 · 中轴线三大殿 3D 虚拟实景",
                    "自午门启程，经内金水桥、太和门步入太和广场，拾级登临三层汉白玉须弥座太和殿、中和殿与保和殿。",
                    null,
                    List.of(
                            HotspotVO.builder()
                                    .id("meridian-gate")
                                    .title("午门 · 五凤楼")
                                    .subtitle("紫禁城正南门")
                                    .era("明永乐十八年（1420年）始建")
                                    .description("午门平面呈凹字形，墩台高峻，上建正楼与东西雁翅楼及四座重檐攒尖方亭，合称“五凤楼”。中门为皇帝御路，两侧门洞供文武百官出入，是明清颁诏与献俘大典之地。")
                                    .markerX(0).markerY(17.5).markerZ(72)
                                    .standX(0).standZ(92)
                                    .lookAtX(0).lookAtY(9).lookAtZ(72)
                                    .build(),
                            HotspotVO.builder()
                                    .id("golden-water-bridges")
                                    .title("内金水桥")
                                    .subtitle("玉带金水五拱桥")
                                    .era("明永乐年间建，清代重修")
                                    .description("内金水河自西北蜿蜒入宫，形似玉带环绕太和门前广场。河上并列五座汉白玉石拱桥，象征儒家“仁、义、礼、智、信”五常，中央御路桥最宽且雕饰龙凤望柱。")
                                    .markerX(0).markerY(5.0).markerZ(44)
                                    .standX(0).standZ(55)
                                    .lookAtX(0).lookAtY(2.5).lookAtZ(42)
                                    .build(),
                            HotspotVO.builder()
                                    .id("gate-of-supreme-harmony")
                                    .title("太和门")
                                    .subtitle("外朝正门 · 御门听政处")
                                    .era("明初称奉天门，清顺治二年改今名")
                                    .description("太和门面阔九间、重檐歇山顶，坐落于汉白玉须弥座之上，门前陈设紫禁城内体量最大的一对威武铜狮。明代皇帝曾在此“御门听政”，昭德、贞度二门分列左右。")
                                    .markerX(0).markerY(15.5).markerZ(22)
                                    .standX(0).standZ(34)
                                    .lookAtX(0).lookAtY(7.5).lookAtZ(22)
                                    .build(),
                            HotspotVO.builder()
                                    .id("taihe-square")
                                    .title("太和广场")
                                    .subtitle("三万平米御道大庭")
                                    .era("明清外朝大典仪仗广场")
                                    .description("广场纵深开阔，不植一草一木以彰显皇权肃穆；东西两侧为体仁阁与弘义阁庑房连廊，地面以多层御砖墁地，中央汉白玉御道直通太和殿丹陛。")
                                    .markerX(-16).markerY(4.5).markerZ(-6)
                                    .standX(0).standZ(4)
                                    .lookAtX(0).lookAtY(10).lookAtZ(-46)
                                    .build(),
                            HotspotVO.builder()
                                    .id("hall-of-supreme-harmony")
                                    .title("太和殿 · 金銮殿")
                                    .subtitle("中国现存最高等级木构古建")
                                    .era("明永乐十八年建，清康熙三十四年重建")
                                    .description("面阔十一间、进深五间，重檐庑殿顶覆黄色琉璃瓦，屹立于三层汉白玉须弥座台基之上。月台前陈设日晷、嘉量、铜龟、铜鹤与鎏金香炉，是登基、大婚、颁诏等最高大典场所。")
                                    .markerX(0).markerY(27.5).markerZ(-46)
                                    .standX(0).standZ(-24)
                                    .lookAtX(0).lookAtY(13).lookAtZ(-46)
                                    .build(),
                            HotspotVO.builder()
                                    .id("hall-of-central-harmony")
                                    .title("中和殿")
                                    .subtitle("外朝中枢 · 四角攒尖宝顶")
                                    .era("明永乐年间建，清顺治改名中和")
                                    .description("平面呈正方形，单檐四角攒尖顶上置鎏金宝顶，小巧玲珑与巍峨的太和殿形成鲜明对比。大典前皇帝在此小憩并接受执事官员朝拜，亦是祭祀前审阅祝文之处。")
                                    .markerX(0).markerY(20.5).markerZ(-74)
                                    .standX(0).standZ(-62)
                                    .lookAtX(0).lookAtY(11.5).lookAtZ(-74)
                                    .build(),
                            HotspotVO.builder()
                                    .id("hall-of-preserving-harmony")
                                    .title("保和殿")
                                    .subtitle("殿试考场 · 除夕赐宴处")
                                    .era("清乾隆后定为科举最高殿试之所")
                                    .description("坐落于工字形三层汉白玉台基最北端，面阔九间重檐歇山顶，内部采用“减柱造”使空间宽敞明亮。清代每逢科举殿试皆在此举行，殿后巨型云龙石雕闻名遐迩。")
                                    .markerX(0).markerY(22.5).markerZ(-98)
                                    .standX(0).standZ(-85)
                                    .lookAtX(0).lookAtY(12).lookAtZ(-98)
                                    .build()
                    )
            ),
            SCENE_NATIONAL_MUSEUM, new SceneDefinition(
                    SCENE_NATIONAL_MUSEUM,
                    "中国国家博物馆 · 古代中国文明殿堂 3D 虚拟实景",
                    "穿行长安街巍峨花岗岩巨柱门廊，步入国家博物馆中央大厅，近观后母戊鼎、四羊方尊、击鼓说唱俑、孝端皇后九龙九凤冠、陶鹰鼎与红山碧玉龙。",
                    null,
                    List.of(
                            HotspotVO.builder()
                                    .id("nmc-colonnade")
                                    .title("国博巍峨巨柱门廊")
                                    .subtitle("天安门广场东侧 · 中华礼仪殿堂")
                                    .era("国家最高历史文化艺术殿堂")
                                    .description("门廊由十根高耸的暖米黄花岗岩凹槽巨柱巍然矗立，上承朱红鎏金中式斗拱挑檐与藻井顶冠，融现代国家建筑气魄与中华传统殿堂礼制于一体，由此步入宏阔的中央大厅。")
                                    .markerX(0).markerY(17.2).markerZ(36)
                                    .standX(0).standZ(60)
                                    .lookAtX(0).lookAtY(9.5).lookAtZ(36)
                                    .build(),
                            HotspotVO.builder()
                                    .id("houmuwu-ding")
                                    .title("后母戊鼎")
                                    .subtitle("重 832.84 千克 · 世界现存最重古代青铜器")
                                    .era("商代晚期（约公元前 13—前 11 世纪）· 河南安阳殷墟出土")
                                    .description("原称司母戊鼎，形制厚重雄浑，立耳、方腹、四柱足，腹壁以饕餮兽面纹、夔龙纹与密排乳钉纹为饰，腹内壁铸有“后母戊”三字铭文，是商王祭祀母亲的国之重器与古代青铜铸造工艺巅峰。")
                                    .markerX(0).markerY(9.2).markerZ(2)
                                    .standX(0).standZ(16)
                                    .lookAtX(0).lookAtY(4.8).lookAtZ(2)
                                    .build(),
                            HotspotVO.builder()
                                    .id("four-ram-zun")
                                    .title("四羊方尊")
                                    .subtitle("臻于极致的商代青铜礼器典范")
                                    .era("商代晚期 · 湖南宁乡出土")
                                    .description("现存商代青铜方尊中体量最大的一件，器身呈大喇叭敞口方形，四角肩部以高浮雕与圆雕结合铸出四尊昂首卷角大公羊，羊角盘旋、神态温顺而庄重，将实用礼器与动物雕塑浑然一体。")
                                    .markerX(-24).markerY(8.8).markerZ(-6)
                                    .standX(-12).standZ(4)
                                    .lookAtX(-24).lookAtY(4.8).lookAtZ(-6)
                                    .build(),
                            HotspotVO.builder()
                                    .id("storyteller-figurine")
                                    .title("击鼓说唱俑")
                                    .subtitle("中华第一笑俑 · 东汉陶塑巅峰之作")
                                    .era("东汉（25—220 年）· 四川成都天回山出土")
                                    .description("灰陶雕塑生动定格了一位汉代民间俳优说唱艺人忘情表演的瞬间：赤膊挺腹、头戴软帻、左臂夹扁鼓、右手扬槌、右足高高翘起打节拍，眉开眼笑的神态充满跨越两千年的鲜活生命力。")
                                    .markerX(24).markerY(8.4).markerZ(-6)
                                    .standX(12).standZ(4)
                                    .lookAtX(24).lookAtY(4.6).lookAtZ(-6)
                                    .build(),
                            HotspotVO.builder()
                                    .id("phoenix-crown")
                                    .title("孝端皇后九龙九凤冠")
                                    .subtitle("明代宫廷点翠珠宝工艺绝唱")
                                    .era("明万历年间 · 北京明定陵出土")
                                    .description("以漆竹丝编成冠胎，通体满饰翠鸟羽毛点翠祥云与九只展翅翠凤，冠顶盘踞金龙戏珠，嵌红蓝宝石百余颗、珍珠数千颗，冠后垂挂六扇鎏金点翠大博鬓，雍容华贵、流光溢彩。")
                                    .markerX(-9).markerY(8.2).markerZ(-32)
                                    .standX(-9).standZ(-18)
                                    .lookAtX(-9).lookAtY(5.0).lookAtZ(-32)
                                    .build(),
                            HotspotVO.builder()
                                    .id("civilization-origin-dais")
                                    .title("陶鹰鼎与红山文化碧玉龙")
                                    .subtitle("仰韶雄鹰陶塑 · 中华第一龙玉器")
                                    .era("新石器时代（距今约 5000—6000 年）")
                                    .description("北殿珍宝高台联袂陈列中华文明源流双绝：仰韶文化陶鹰鼎以双鹰爪与厚尾构成三足鼎立、呆萌威武，是首批禁止出国展出的国宝；红山文化碧玉 C 形龙体态蜷曲如虹、长鬣飘飞，被誉为“中华第一龙”。")
                                    .markerX(4.5).markerY(8.2).markerZ(-32)
                                    .standX(4.5).standZ(-18)
                                    .lookAtX(4.5).lookAtY(5.0).lookAtZ(-32)
                                    .build()
                    )
            ),
            SCENE_SANXINGDUI_MUSEUM, new SceneDefinition(
                    SCENE_SANXINGDUI_MUSEUM,
                    "三星堆博物馆 · 古蜀青铜文明 3D 虚拟实景",
                    "穿行“堆列三星”青铜幕墙新馆，近观一号青铜神树、青铜大立人、青铜纵目面具、黄金面具与金杖，探访古蜀祭祀坑遗址。",
                    null,
                    List.of(
                            HotspotVO.builder()
                                    .id("sanxingdui-eye-facade")
                                    .title("堆列三星 · 古蜀之眼门厅")
                                    .subtitle("三座覆土青铜斜坡体量新馆")
                                    .era("三星堆新馆建筑地标")
                                    .description("建筑以“堆列三星、古蜀之眼”为灵感，由三座倾斜的夯土砂岩与青铜幕墙体量错落交叠，悬挑玻璃天眼如纵目凝望鸭子河畔，串联古蜀遗址与现代展陈空间。")
                                    .markerX(0).markerY(16.5).markerZ(42)
                                    .standX(0).standZ(64)
                                    .lookAtX(0).lookAtY(9.0).lookAtZ(36)
                                    .build(),
                            HotspotVO.builder()
                                    .id("sacred-bronze-tree")
                                    .title("一号青铜神树")
                                    .subtitle("通高 3.96 米 · 镇馆之宝")
                                    .era("商代晚期（约公元前 1200 年）· 二号祭祀坑出土")
                                    .description("由底座神山、树干、三层九枝及立于枝头的九只太阳神鸟组成，一条巨龙沿树干蜿蜒俯冲。象征沟通天地的“建木 / 扶桑”神树，展现古蜀先民瑰丽的宇宙观与高超铸铜工艺。")
                                    .markerX(0).markerY(16.5).markerZ(0)
                                    .standX(0).standZ(17)
                                    .lookAtX(0).lookAtY(7.5).lookAtZ(0)
                                    .build(),
                            HotspotVO.builder()
                                    .id("bronze-standing-figure")
                                    .title("青铜大立人像")
                                    .subtitle("通高 2.608 米 · 东方青铜雕像之冠")
                                    .era("商代晚期 · 二号祭祀坑出土")
                                    .description("头戴高冠、身穿繁复纹饰窄袖半臂长袍、赤足立于兽面怪兽方座之上，夸张修长的双手在胸前呈环握姿态，学者推测其为古蜀集神权与王权于一身的大祭司或蜀王。")
                                    .markerX(-24).markerY(11.2).markerZ(-8)
                                    .standX(-12).standZ(2)
                                    .lookAtX(-24).lookAtY(5.8).lookAtZ(-8)
                                    .build(),
                            HotspotVO.builder()
                                    .id("protruding-eye-mask")
                                    .title("青铜纵目面具")
                                    .subtitle("宽 1.38 米 · 千里眼顺风耳神格化身")
                                    .era("商代晚期 · 二号祭祀坑出土")
                                    .description("双目呈柱状大幅向前凸出长达 16 厘米，双耳向两侧充分展开，额间铸有卷云状夔龙额饰，被认为与古史记载中“纵目”的古蜀始祖蚕丛密切相关。")
                                    .markerX(24).markerY(11.2).markerZ(-8)
                                    .standX(12).standZ(2)
                                    .lookAtX(24).lookAtY(5.8).lookAtZ(-8)
                                    .build(),
                            HotspotVO.builder()
                                    .id("gold-mask-scepter")
                                    .title("黄金面具 · 金杖与青铜太阳轮")
                                    .subtitle("古蜀王权礼器与太阳崇拜珍宝台")
                                    .era("商代晚期 · 一/五号祭祀坑出土")
                                    .description("纯金锤揲而成的黄金面具薄如蝉翼而光泽夺目；长 1.43 米的金杖精雕人头、鱼、鸟与箭纹，为最高权力象征；旁列五芒青铜太阳轮，印证古蜀浓厚的太阳崇拜。")
                                    .markerX(0).markerY(10.8).markerZ(-32)
                                    .standX(0).standZ(-18)
                                    .lookAtX(0).lookAtY(5.0).lookAtZ(-32)
                                    .build(),
                            HotspotVO.builder()
                                    .id("sacrificial-pits")
                                    .title("古蜀祭祀坑考古遗址区")
                                    .subtitle("一至八号祭祀坑探方实景复原")
                                    .era("1986 年发现，2020-2022 年新一轮考古发掘")
                                    .description("北部遗址区按阶梯探方结构还原了古蜀大型祭祀掩埋坑现场，架设高空考古观测栈道与玻璃保护穹顶，再现象牙、青铜神坛与玉礼器层叠出土的震撼场景。")
                                    .markerX(0).markerY(6.8).markerZ(-64)
                                    .standX(0).standZ(-49)
                                    .lookAtX(0).lookAtY(0.5).lookAtZ(-65)
                                    .build()
                    )
            )
    );

    private final MultiLevelSpotCacheService multiLevelSpotCacheService;
    private final ETicketMapper eTicketMapper;

    public static boolean isSceneReady(String spotCode) {
        return spotCode != null && SCENE_CATALOG.containsKey(spotCode.trim().toUpperCase());
    }

    public boolean isTourAvailable(String spotCode) {
        return isSceneReady(spotCode);
    }

    /**
     * Verifies whether the authenticated user holds a valid non-voided e-ticket (UNUSED or CHECKED_IN)
     * for the requested scenic spot without mutating ticket status, or allows ADMIN preview.
     */
    public VirtualTourAccessVO verifyAndGetAccess(AuthUser currentUser, Long spotId) {
        ScenicSpot spot = multiLevelSpotCacheService.getSpotDetail(spotId)
                .orElseThrow(() -> new BizException(ErrorCode.SPOT_NOT_FOUND));

        String normalizedCode = spot.getCode() == null ? "" : spot.getCode().trim().toUpperCase();
        SceneDefinition scene = SCENE_CATALOG.get(normalizedCode);
        if (scene == null) {
            throw new BizException(ErrorCode.VIRTUAL_TOUR_NOT_READY,
                    "「" + spot.getName() + "」的 3D 虚拟建模场景正在筹备中，敬请期待");
        }

        ETicket validTicket = eTicketMapper.selectLatestValidByUserAndSpot(currentUser.userId(), spotId);
        if (validTicket != null) {
            log.info("Virtual 3D tour granted via ticket: userId={}, spotId={}, ticketCode={}",
                    currentUser.userId(), spotId, validTicket.getTicketCode());
            return VirtualTourAccessVO.builder()
                    .spotId(spot.getId())
                    .spotCode(spot.getCode())
                    .spotName(spot.getName())
                    .sceneCode(scene.sceneCode())
                    .sceneTitle(scene.title())
                    .sceneSubtitle(scene.subtitle())
                    .accessMode(ACCESS_TICKET_HOLDER)
                    .ticketCode(validTicket.getTicketCode())
                    .visitorName(validTicket.getVisitorName())
                    .playDate(validTicket.getPlayDate())
                    .timeSlotLabel(TimeSlot.labelOf(validTicket.getTimeSlot()))
                    .customModelUrl(scene.customModelUrl())
                    .hotspots(scene.hotspots())
                    .build();
        }

        if (currentUser.role() == UserRole.ADMIN) {
            log.info("Virtual 3D tour granted via ADMIN_PREVIEW: userId={}, spotId={}",
                    currentUser.userId(), spotId);
            return VirtualTourAccessVO.builder()
                    .spotId(spot.getId())
                    .spotCode(spot.getCode())
                    .spotName(spot.getName())
                    .sceneCode(scene.sceneCode())
                    .sceneTitle(scene.title())
                    .sceneSubtitle(scene.subtitle())
                    .accessMode(ACCESS_ADMIN_PREVIEW)
                    .customModelUrl(scene.customModelUrl())
                    .hotspots(scene.hotspots())
                    .build();
        }

        throw new BizException(ErrorCode.VIRTUAL_TOUR_ACCESS_DENIED,
                "您尚未持有「" + spot.getName() + "」的有效电子门票，请先购票后再进入 3D 虚拟漫游");
    }
}
