<template>
	<NuxtRouteAnnouncer />
	<NuxtLoadingIndicator :height="2" color="var(--color-accent)" error-color="var(--color-danger)" />
	<NuxtLayout>
		<NuxtPage />
	</NuxtLayout>
</template>
