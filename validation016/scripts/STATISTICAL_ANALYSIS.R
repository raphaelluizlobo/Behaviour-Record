setwd('validation016')
read <- function(name) read.csv(paste0('tables/',name,'.csv'),stringsAsFactors=FALSE)
video <- read('VIDEO_VALIDATION_RESULTS')
media <- subset(video,arm=='synthetic')
takes <- read.csv('derived/takes.csv')
arrive <- read('ARRIVE_VALIDATION_RESULTS')
stopifnot(nrow(takes)==545,sum(arrive$rows)==540,nrow(media)==6)
metrics <- c(usable=sum(media$status=='ok'),scheduled=nrow(media),
             mapping=sum(takes$status=='PASS'),attempts=nrow(takes),
             bias_s=mean(media$duration_error_s),median_absolute_error_s=median(media$abs_duration_error_s),
             max_interval_ms=max(media$max_interval_ms),gaps=sum(media$gaps_gt_1_5_target_period),
             matched=sum(arrive$matched),applicable=sum(arrive$applicable))
print(metrics)
write.csv(data.frame(metric=names(metrics),value=metrics),'derived/descriptive.csv',row.names=FALSE)
# Design calculation only. No binomial sampling assumption for deterministic conformance tests.
n <- c(18,60,100,300)
write.csv(data.frame(independent_captures=n,assumed_failures=0,upper_one_sided_95=1-0.05^(1/n)),
          'derived/prospective_precision_only.csv',row.names=FALSE)
# For a future locked family of independent binary pairs. Clustered sessions require a redesign.
paired <- function(br,control) {
  stopifnot(length(br)==length(control),length(br)>0,all(c(br,control) %in% 0:1))
  delta <- br-control
  discordant <- sum(delta!=0)
  p <- if(discordant==0) 1 else binom.test(sum(delta==1),discordant)$p.value
  c(risk_difference=mean(delta),discordant=discordant,p=p)
}
family <- function(pairs) {
  result <- t(vapply(pairs,function(x) paired(x$br,x$control),numeric(3)))
  cbind(result,Holm=p.adjust(result[,'p'],method='holm'))
}
draw <- function(id) {
  par(mar=c(4.5,5,3,1),las=1,cex=.94,fg='#263848',col.axis='#263848')
  if(id=='workflow') {
    y <- barplot(arrive$rows,horiz=TRUE,names.arg=arrive$plan,xlim=c(0,475),border=NA,
                 col='#116E73',xlab='Scheduled synthetic records',main='Workflow coverage by scenario')
    text(arrive$rows+8,y,arrive$rows,adj=0)
  } else {
    x <- seq_len(nrow(media))
    plot(x,media$p95_interval_ms,ylim=c(32.6,34.6),xaxt='n',bty='l',pch=17,col='#B54B25',
         xlab='Output container',ylab='',main='Frame intervals in synthetic conversions')
    mtext('Interval (ms)',side=2,line=3,las=0)
    axis(1,x,toupper(media$case_id))
    abline(h=1000/30,lty=3,col='grey40')
    points(x,media$median_interval_ms,pch=1,cex=1.6,col='#116E73')
    legend('topleft',c('Median','95th percentile','Nominal'),pch=c(1,17,NA),lty=c(NA,NA,3),
           col=c('#116E73','#B54B25','grey40'),bty='n',horiz=TRUE)
  }
}
for(id in c('workflow','intervals')) {
  path <- paste0('figures/',id)
  svg(paste0(path,'.svg'),width=7,height=4.5); draw(id); dev.off()
  pdf(paste0(path,'.pdf'),width=7,height=4.5,useDingbats=FALSE); draw(id); dev.off()
  tiff(paste0(path,'.tiff'),width=7,height=4.5,units='in',res=600,compression='lzw'); draw(id); dev.off()
}
sessionInfo()
