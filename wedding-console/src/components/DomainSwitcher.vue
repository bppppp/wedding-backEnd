<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, Check, Switch } from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

const currentName = computed(() => auth.activeDomain?.name ?? '暂无可用域')

function onCommand(id: number) {
  if (id !== auth.activeDomainId) {
    auth.setActiveDomain(id)
  }
}
</script>

<template>
  <el-dropdown trigger="click" :disabled="!auth.domains.length" @command="onCommand">
    <button class="domain-trigger" type="button">
      <el-icon class="domain-trigger__icon"><Switch /></el-icon>
      <span class="domain-trigger__text">
        <span class="domain-trigger__label">当前域</span>
        <span class="domain-trigger__name">{{ currentName }}</span>
      </span>
      <el-icon class="domain-trigger__arrow"><ArrowDown /></el-icon>
    </button>
    <template #dropdown>
      <el-dropdown-menu class="domain-menu">
        <el-dropdown-item
          v-for="domain in auth.domains"
          :key="domain.id"
          :command="domain.id"
          :class="{ 'is-current': domain.id === auth.activeDomainId }"
        >
          <div class="domain-menu__item">
            <span class="domain-menu__name">
              {{ domain.name }}
              <el-tag v-if="domain.status !== 'ACTIVE'" size="small" type="warning">停用</el-tag>
            </span>
            <span class="domain-menu__key">{{ domain.domainKey }}</span>
          </div>
          <el-icon v-if="domain.id === auth.activeDomainId" class="domain-menu__check">
            <Check />
          </el-icon>
        </el-dropdown-item>
        <div v-if="!auth.domains.length" class="domain-menu__empty">还没有可访问的域</div>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<style scoped>
.domain-trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 208px;
  max-width: 300px;
  padding: 7px 12px;
  cursor: pointer;
  background: #fffdfc;
  border: 1px solid var(--line);
  border-radius: 11px;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.domain-trigger:hover {
  border-color: #e2cbd2;
  box-shadow: 0 6px 20px -14px rgba(36, 31, 33, 0.5);
}

.domain-trigger__icon {
  flex: none;
  color: var(--brand);
}

.domain-trigger__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  line-height: 1.25;
}

.domain-trigger__label {
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--muted);
}

.domain-trigger__name {
  max-width: 100%;
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.domain-trigger__arrow {
  flex: none;
  font-size: 12px;
  color: var(--muted);
}
</style>

<style>
.domain-menu {
  min-width: 260px;
  padding: 6px;
}

.domain-menu .el-dropdown-menu__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 8px;
}

.domain-menu .el-dropdown-menu__item.is-current {
  background: var(--brand-soft);
}

.domain-menu__item {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}

.domain-menu__name {
  display: flex;
  gap: 6px;
  align-items: center;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.domain-menu__key {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--muted);
}

.domain-menu__check {
  color: var(--brand);
}

.domain-menu__empty {
  padding: 12px;
  font-size: 12px;
  color: var(--muted);
}
</style>
