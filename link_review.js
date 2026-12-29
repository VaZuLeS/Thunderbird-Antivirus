document.addEventListener('DOMContentLoaded', async () => {
    await ThundyI18n.ready;
    const t = key => ThundyI18n.get(key);
    const reviewId = location.hash.slice(1);
    const status = document.getElementById('review-status');
    const services = document.getElementById('review-services');
    const recheck = document.getElementById('review-recheck');
    const back = document.getElementById('review-return');
    let sending = false;
    let submission = null;

    function updateActions() {
        const checkable = ['unconfirmed','unassigned','sending'].includes(submission?.state);
        recheck.hidden = !checkable || submission.checked && submission.state === 'unassigned';
        recheck.disabled = sending;
        back.disabled = sending;
        for (const button of services.querySelectorAll('[data-provider]')) {
            button.disabled = sending || !!submission &&
                (submission.state !== 'unconfirmed' || !submission.checked || submission.provider !== button.dataset.provider);
        }
    }

    function showSubmission() {
        const label = {accepted:'transferAccepted',sending:'scanRunning',unassigned:'linkReviewUnassigned',
            unconfirmed:submission?.checked ? 'linkReviewDuplicateWarning' : 'scanTransferInterrupted'}[submission?.state];
        if (label) status.textContent = t(label);
        return !!label;
    }

    function focusNext(fallback) {
        if (submission?.state === 'unconfirmed' && submission.checked) {
            services.querySelector('button[data-provider]:enabled')?.focus();
            if (services.contains(document.activeElement)) return;
        }
        if (!recheck.hidden) recheck.focus();
        else if (!submission && fallback && !fallback.disabled) fallback.focus();
        else back.focus();
    }

    back.addEventListener('click', async () => {
        back.disabled = true;
        try {
            const result = await browser.runtime.sendMessage({action:'returnFromLinkReview',reviewId});
            if (!result?.success) status.textContent = ThundyAnalysis.transferError(result,t);
        } catch (_) {
            status.textContent = t('scanRuntimeUnavailable');
        } finally {
            back.disabled = false;
            back.focus();
        }
    });

    recheck.addEventListener('click', async () => {
        if (sending) return;
        sending = true;
        updateActions();
        try {
            const result = await browser.runtime.sendMessage({action:'recheckLinkSubmission',reviewId});
            if (result?.success) {
                submission = result.submission;
                if (!showSubmission()) status.textContent = '';
            } else {
                status.textContent = ThundyAnalysis.transferError(result,t);
            }
        } catch (_) {
            status.textContent = t('scanRuntimeUnavailable');
        } finally {
            sending = false;
            updateActions();
            focusNext(services.querySelector('button[data-provider]:enabled'));
        }
    });

    const openSettings = (code, provider) => {
        const button = document.createElement('button');
        const privacy = ['EXTERNAL_ANALYSIS_DISABLED','TIER_REQUIRES_MAX'].includes(code);
        button.textContent = t(code === 'EXTERNAL_ANALYSIS_DISABLED' ? 'scanGrantConsent' : privacy ? 'scanOpenPrivacy' :
            code === 'HOST_PERMISSION_MISSING' ? 'providerGrantAccess' : 'scanConfigureProvider');
        button.type = 'button';
        button.addEventListener('click', () => browser.runtime.sendMessage({action:'openScanSettings',
            section:privacy ? 'privacy' : 'providers', provider}));
        return button;
    };
    try {
        const result = await browser.runtime.sendMessage({action:'linkReviewOptions', reviewId});
        if (!result?.success) {
            status.textContent = ThundyAnalysis.transferError(result,t);
            return;
        }
        submission = result.submission;
        for (const {provider,name,code} of result.options) {
            const row = document.createElement('section');
            const title = document.createElement('h2');
            title.textContent = name;
            row.append(title);
            if (code) {
                const help = document.createElement('p');
                help.textContent = ThundyAnalysis.transferError({code},t);
                row.append(help,openSettings(code,provider));
            } else {
                const check = document.createElement('button');
                check.type = 'button';
                check.textContent = t('transferReview');
                check.setAttribute('aria-label', t('transferReview')+' · '+name);
                check.dataset.provider = provider;
                check.addEventListener('click', async () => {
                    if (sending) return;
                    sending = true;
                    status.textContent = '';
                    updateActions();
                    try {
                        const answer = await ThundyAnalysis.confirmTransfer({provider,reviewId},t);
                        if (answer?.status === 'success') {
                            submission = {state:'accepted',provider};
                            showSubmission();
                        } else if (answer?.submission) {
                            submission = answer.submission;
                            showSubmission();
                        } else if (answer?.status !== 'cancelled') {
                            status.textContent = ThundyAnalysis.transferError(answer,t);
                            if (['EXTERNAL_ANALYSIS_DISABLED','TIER_REQUIRES_MAX','HOST_PERMISSION_MISSING',
                                'PROVIDER_UNCONFIGURED','PROVIDER_DISABLED','invalid_key'].includes(answer?.code)) {
                                status.append(' ',openSettings(answer.code,provider));
                            }
                        } else {
                            showSubmission();
                        }
                    } catch (_) {
                        submission = {state:'unconfirmed',provider};
                        showSubmission();
                    } finally {
                        sending = false;
                        updateActions();
                        focusNext(check);
                    }
                });
                row.append(check);
            }
            services.append(row);
        }
        showSubmission();
        updateActions();
    } catch (_) {
        status.textContent = t('scanRuntimeUnavailable');
    }
});
