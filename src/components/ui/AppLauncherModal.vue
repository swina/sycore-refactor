<script setup>
import ModalShell from '@/components/ui/ModalShell.vue'
import AppLauncher from '@/components/ui/AppLauncher.vue'

const emit = defineEmits(['close'])
</script>

<template>
  <ModalShell title="Apps" size="xl" zClass="z-[1050]" @close="emit('close')">
    <AppLauncher @select="emit('close')" />
  </ModalShell>
</template>
