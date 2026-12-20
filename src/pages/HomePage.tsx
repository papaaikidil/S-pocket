import { useAppState } from '../hooks/useAppState'
import {
  BalanceCard, BudgetCard, CashFlowCard, GoalsCard, HomeHeader, HomeSkeleton, RecentCard, SummaryCards,
} from '../components/features/home/HomeSections'

export default function HomePage() {
  const { status } = useAppState()
  return (
    <>
      <HomeHeader />
      {status === 'loading' ? (
        <HomeSkeleton />
      ) : (
        <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
          <div className="space-y-4">
            <BalanceCard />
            <SummaryCards />
            <CashFlowCard />
          </div>
          <div className="space-y-4">
            <BudgetCard />
            <GoalsCard />
            <RecentCard />
          </div>
        </div>
      )}
    </>
  )
}
