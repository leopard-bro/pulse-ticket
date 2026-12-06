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
