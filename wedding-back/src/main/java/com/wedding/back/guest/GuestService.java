package com.wedding.back.guest;

import com.wedding.back.account.Account;
import com.wedding.back.common.ApiException;
import com.wedding.back.common.Texts;
import com.wedding.back.domain.Domain;
import com.wedding.back.domain.DomainAccessService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 域内宾客白名单：被邀请来参加婚礼的人员名单，姓名作为域内唯一 key。
 *
 * <p>房东与获得该域授权的租户都可以维护；其他账号一律 403。
 */
@Service
public class GuestService {

    private static final int MAX_PHONE_LENGTH = 32;
    private static final int MAX_REMARK_LENGTH = 255;

    private final GuestRepository guestRepository;
    private final DomainAccessService domainAccessService;

    public GuestService(GuestRepository guestRepository, DomainAccessService domainAccessService) {
        this.guestRepository = guestRepository;
        this.domainAccessService = domainAccessService;
    }

    public List<GuestView> list(Account account, Long activeDomainId, long domainId) {
        requireCurrentDomain(account, activeDomainId, domainId);
        return guestRepository.findAllByDomain(domainId).stream()
                .map(GuestView::of)
                .toList();
    }

    @Transactional
    public GuestView create(Account account, Long activeDomainId, long domainId, GuestDtos.Create request) {
        requireWritableCurrentDomain(account, activeDomainId, domainId);
        String name = Texts.require(request.name(), "宾客姓名", 64);
        guestRepository.findByDomainAndName(domainId, name).ifPresent(existing -> {
            throw ApiException.conflict("名单中已有「" + name + "」，同一域内姓名不能重复");
        });

        long id;
        try {
            id = guestRepository.insert(domainId, name,
                    normalizePhone(request.phone()), normalizeRemark(request.remark()));
        } catch (DuplicateKeyException ex) {
            // 并发或数据库排序规则差异时，唯一约束兜底
            throw ApiException.conflict("名单中已有「" + name + "」，同一域内姓名不能重复");
        }
        return guestRepository.findById(id)
                .map(GuestView::of)
                .orElseThrow(() -> new IllegalStateException("新增宾客失败：查不到刚写入的记录"));
    }

    @Transactional
    public GuestView update(Account account, Long activeDomainId, long domainId, long guestId, GuestDtos.Update request) {
        requireWritableCurrentDomain(account, activeDomainId, domainId);
        Guest guest = requireGuest(domainId, guestId);
        String name = Texts.require(request.name(), "宾客姓名", 64);

        guestRepository.findByDomainAndName(domainId, name)
                .filter(other -> other.id() != guest.id())
                .ifPresent(other -> {
                    throw ApiException.conflict("名单中已有「" + name + "」，同一域内姓名不能重复");
                });

        try {
            guestRepository.update(guestId, name,
                    normalizePhone(request.phone()), normalizeRemark(request.remark()));
        } catch (DuplicateKeyException ex) {
            throw ApiException.conflict("名单中已有「" + name + "」，同一域内姓名不能重复");
        }
        return guestRepository.findById(guestId)
                .map(GuestView::of)
                .orElseThrow(() -> ApiException.notFound("宾客不存在"));
    }

    @Transactional
    public void delete(Account account, Long activeDomainId, long domainId, long guestId) {
        requireWritableCurrentDomain(account, activeDomainId, domainId);
        requireGuest(domainId, guestId);
        guestRepository.delete(guestId);
    }

    /**
     * 白名单属于域内数据：请求必须指向当前域（X-Domain-Id）。
     *
     * <p>即使账号被授权了多个域，也只能看到当前域的数据；换域必须先切换。
     */
    private Domain requireCurrentDomain(Account account, Long activeDomainId, long domainId) {
        if (activeDomainId == null || activeDomainId.longValue() != domainId) {
            throw ApiException.forbidden("只能访问当前域的数据，请先切换到该域");
        }
        return domainAccessService.requireAccessible(account, domainId);
    }

    /** 写操作额外要求域未停用（房东不受限）。 */
    private Domain requireWritableCurrentDomain(Account account, Long activeDomainId, long domainId) {
        Domain domain = requireCurrentDomain(account, activeDomainId, domainId);
        if (!account.isLandlord() && !domain.isActive()) {
            throw ApiException.forbidden("该域已被房东停用，暂时无法修改宾客名单");
        }
        return domain;
    }

    /** 宾客必须属于当前域，跨域访问一律当作不存在，避免泄露。 */
    private Guest requireGuest(long domainId, long guestId) {
        Guest guest = guestRepository.findById(guestId)
                .orElseThrow(() -> ApiException.notFound("宾客不存在"));
        if (guest.domainId() != domainId) {
            throw ApiException.notFound("宾客不存在");
        }
        return guest;
    }

    private static String normalizePhone(String raw) {
        String phone = Texts.trimToNull(raw);
        if (phone != null && phone.length() > MAX_PHONE_LENGTH) {
            throw ApiException.badRequest("手机号不能超过 " + MAX_PHONE_LENGTH + " 个字符");
        }
        return phone;
    }

    private static String normalizeRemark(String raw) {
        String remark = Texts.trimToNull(raw);
        if (remark != null && remark.length() > MAX_REMARK_LENGTH) {
            throw ApiException.badRequest("备注不能超过 " + MAX_REMARK_LENGTH + " 个字符");
        }
        return remark;
    }
}
