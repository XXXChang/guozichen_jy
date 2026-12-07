// 修改礼物名称即可；奖池或版本变化后，会开始新的一轮（三次抽取）。
window.BIRTHDAY_GIFTS = {
    version: 'birthday-22-wheel-1',
    prizes: [
        { id: 'gift-01', name: '礼物1' },
        { id: 'gift-02', name: '礼物2' },
        { id: 'try-again-01', name: '下次好运~', isRetry: true },
        { id: 'gift-03', name: '礼物3' },
        { id: 'gift-04', name: '礼物4' },
        { id: 'try-again-02', name: '下次好运~', isRetry: true },
        { id: 'gift-05', name: '礼物5' },
        { id: 'gift-06', name: '礼物6' },
        { id: 'try-again-03', name: '下次好运~', isRetry: true }
    ],
    // 第三次抽取过程中才出现，不提前放进普通奖池。
    surprisePrize: { id: 'gift-all', name: '以上全部选项' }
};
